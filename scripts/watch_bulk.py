#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""watch_bulk.py — bulk_gen.py 出图队列的后台监视 / 看门狗。

每 --interval 秒巡检一次（默认 60 秒）：
  - Qwen Atelier 服务是否可用（/api/status）、引擎状态、电源保护、显存/内存余量
  - bulk_gen.py 进程是否还活着（不在就自动拉起，除非主人主动停了队列）
  - bulk_gen.log 是否在增长、当前批次进度、最近成功/失败、分级情况
正常时静默写状态文件；异常时追加告警文件，并（默认）自动重启 bulk_gen。

用法：
    python watch_bulk.py --interval 60 --hours 24
    python watch_bulk.py --dry-once          # 只巡检一次，打印状态后退出（测试用）
    python watch_bulk.py --no-restart        # 只看不拉

退出：
    创建 scripts\\bulk_monitor.stop，或创建 scripts\\bulk_gen.stop（主人主动停队列）
状态：scripts\\bulk_monitor_status.json
告警：scripts\\bulk_monitor.alert（追加式）
日志：scripts\\bulk_monitor.log
"""
from __future__ import annotations

import argparse
import http.client
import json
import os
import re
import subprocess
import sys
import time
from datetime import datetime

try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")
except Exception:  # noqa: BLE001
    pass

ROOT = r"F:\Qwen2.1imgQ6"
SCRIPTS = os.path.join(ROOT, "scripts")
PY = os.path.join(ROOT, ".venv", "Scripts", "python.exe")
BULK = os.path.join(SCRIPTS, "bulk_gen.py")
BULK_LOG = os.path.join(SCRIPTS, "bulk_gen.log")
BULK_STOP = os.path.join(SCRIPTS, "bulk_gen.stop")
MON_STOP = os.path.join(SCRIPTS, "bulk_monitor.stop")
STATUS = os.path.join(SCRIPTS, "bulk_monitor_status.json")
ALERT = os.path.join(SCRIPTS, "bulk_monitor.alert")
MON_LOG = os.path.join(SCRIPTS, "bulk_monitor.log")

DETACH = 0x00000008 | 0x08000000  # DETACHED_PROCESS | CREATE_NO_WINDOW
PS_FIND = (
    'Get-CimInstance Win32_Process -Filter "Name=\'python.exe\'" | '
    "Where-Object { $_.CommandLine -like '*bulk_gen.py*' } | "
    "ForEach-Object { $_.ProcessId }"
)

GIB = 1024.0 ** 3


def now_str():
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def api(path, timeout=6):
    conn = http.client.HTTPConnection("127.0.0.1", 17860, timeout=timeout)
    try:
        conn.request("GET", "/api/" + path, headers={"Accept": "application/json"})
        resp = conn.getresponse()
        payload = resp.read()
        if resp.status >= 400:
            raise RuntimeError("HTTP %s" % resp.status)
        return json.loads(payload)
    finally:
        conn.close()


def log(msg, alert=False):
    line = "%s %s" % (now_str(), msg)
    print(line, flush=True)
    try:
        with open(MON_LOG, "a", encoding="utf-8") as f:
            f.write(line + "\n")
        if alert:
            with open(ALERT, "a", encoding="utf-8") as f:
                f.write(line + "\n")
    except OSError:
        pass


def write_json(path, data):
    tmp = path + ".tmp"
    try:
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
        os.replace(tmp, path)
    except OSError:
        pass


def find_bulk_pids():
    try:
        out = subprocess.run(
            ["powershell", "-NoProfile", "-NonInteractive", "-Command", PS_FIND],
            capture_output=True, text=True, timeout=25,
        )
        return [int(x) for x in out.stdout.split() if x.strip().isdigit()]
    except Exception:  # noqa: BLE001
        return []


def restart_bulk():
    subprocess.Popen(
        [PY, "bulk_gen.py"], cwd=SCRIPTS, creationflags=DETACH,
        stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        close_fds=True,
    )


RE_IDX = re.compile(r"\[(\d+)/(\d+)\]")
RE_OK = re.compile(r"\[(\d+/\d+)\] OK ([0-9a-f]{32}) (\S+) class=(\w+)")
RE_SUBMIT = re.compile(r"\[(\d+/\d+)\] (.+?) (\d+)x(\d+) → ([0-9a-f]{32})")
RE_FAIL = re.compile(r"结束于 (failed|cancelled|stopped)")
RE_SKIP = re.compile(r"跳过（")


class Monitor:
    def __init__(self, args):
        self.args = args
        self.started = time.time()
        self.http_fail = 0
        self.bulk_pids = []
        self.log_size = 0
        self.log_mtime = 0.0
        self.log_offset = 0
        self.total_ok = 0
        self.ok_since = 0
        self.fail_times = []
        self.skip_times = []
        self.recent_classes = []
        self.last_seconds = None
        self.slow_times = []
        self.last_ok_at = None
        self.last_line_at = None
        self.current_label = "-"
        self.current_idx = "-"
        self.restart_times = []
        self.give_up = False
        self.alerts = []          # [{time, key, msg}]
        self.alert_cooldown = {}
        self.last_alert_ts = 0.0
        self.last_heartbeat = 0.0
        self.last_progress = None
        self.stall_alert_at = 0.0
        self.running = True
        self.scan_existing_log()

    # ---- 初始扫描：统计历史出图数、初始化读位置 ----
    def scan_existing_log(self):
        try:
            with open(BULK_LOG, "r", encoding="utf-8", errors="replace") as f:
                lines = f.readlines()
        except OSError:
            lines = []
        self.total_ok = sum(1 for ln in lines if " OK " in ln)
        self.log_size = os.path.getsize(BULK_LOG) if os.path.exists(BULK_LOG) else 0
        self.log_offset = self.log_size
        self.log_mtime = os.path.getmtime(BULK_LOG) if os.path.exists(BULK_LOG) else 0.0

    # ---- 增量读日志 ----
    def read_new_lines(self):
        if not os.path.exists(BULK_LOG):
            return []
        size = os.path.getsize(BULK_LOG)
        if size < self.log_size:  # 被截断/换文件
            self.log_offset = 0
        if size == self.log_size:
            return []
        self.log_size = size
        try:
            with open(BULK_LOG, "r", encoding="utf-8", errors="replace") as f:
                f.seek(self.log_offset)
                chunk = f.read()
                self.log_offset = f.tell()
        except OSError:
            return []
        lines = [ln for ln in chunk.splitlines() if ln.strip()]
        if lines:
            self.last_line_at = time.time()
        return lines

    def handle_lines(self, lines):
        for ln in lines:
            m = RE_OK.search(ln)
            if m:
                self.total_ok += 1
                self.ok_since += 1
                self.last_ok_at = time.time()
                self.recent_classes.append(m.group(4))
                self.recent_classes = self.recent_classes[-8:]
                try:
                    self.last_seconds = float(m.group(3).rstrip("s"))
                except ValueError:
                    self.last_seconds = None
                if self.last_seconds is not None and self.last_seconds >= 300:
                    self.slow_times.append(time.time())
            m = RE_SUBMIT.search(ln)
            if m:
                self.current_idx = m.group(1)
                self.current_label = "%s %sx%s" % (m.group(2), m.group(3), m.group(4))
            if RE_FAIL.search(ln):
                self.fail_times.append(time.time())
            if RE_SKIP.search(ln):
                self.skip_times.append(time.time())
        cutoff = time.time() - 15 * 60
        self.fail_times = [t for t in self.fail_times if t >= cutoff]
        self.skip_times = [t for t in self.skip_times if t >= cutoff]
        self.slow_times = [t for t in self.slow_times if t >= cutoff]

    # ---- 告警（带冷却，避免刷屏）----
    def alert(self, key, msg, cooldown=1800):
        last = self.alert_cooldown.get(key, 0.0)
        if time.time() - last < cooldown:
            return False
        self.alert_cooldown[key] = time.time()
        self.last_alert_ts = time.time()
        entry = {"time": now_str(), "key": key, "msg": msg}
        self.alerts.append(entry)
        self.alerts = self.alerts[-20:]
        log("ALERT [%s] %s" % (key, msg), alert=True)
        return True

    def sample(self):
        st = None
        try:
            st = api("status")
            self.http_fail = 0
        except Exception:  # noqa: BLE001
            self.http_fail += 1
            if self.http_fail >= 3:
                self.alert("service", "服务连续 %d 次无响应（17860），出图已停" % self.http_fail)
            return

        eng = st.get("engine") or {}
        models = st.get("models") or {}
        gpu = st.get("gpu") or {}
        mem = st.get("memory") or {}
        power = eng.get("power") or {}
        blockers = models.get("blockers") or []

        # 服务/引擎健康
        if eng.get("engine_lost"):
            self.alert("engine_lost", "引擎丢失（engine_lost），需要重新加载模型")
        if eng.get("state") == "error":
            self.alert("engine_error", "引擎报错：%s" % eng.get("error"))
        if eng.get("draining"):
            self.alert("engine_draining", "引擎正在卸载（draining），队列会停")
        if power.get("blocked"):
            self.alert("power", "电源保护已触发（未插电/电量低），队列会被拦下")
        elif power.get("on_battery"):
            self.alert("battery", "当前在用电池供电，出图可能被电源保护中断")
        avail = mem.get("available") or 0
        if avail and avail < 1.5 * GIB:
            self.alert("low_mem", "可用内存 %.1f GB < 1.5 GB，出图可能掉到 400 秒级（内存换页）" % (avail / GIB))
        vfree = gpu.get("free") or 0
        if vfree and vfree < 0.6 * GIB and not blockers:
            self.alert("low_vram", "显存余量 %.2f GB < 0.6 GB" % (vfree / GIB))

        # bulk 进程
        self.bulk_pids = find_bulk_pids()
        bulk_alive = bool(self.bulk_pids)
        if not bulk_alive and not os.path.exists(BULK_STOP):
            if self.args.no_restart:
                self.alert("bulk_dead", "bulk_gen 进程不在了（未自动重启：--no-restart）")
            elif self.give_up:
                self.alert("bulk_dead_stop", "bulk_gen 反复退出，监控已放弃自动重启，请人工处理")
            else:
                cutoff = time.time() - 3600
                self.restart_times = [t for t in self.restart_times if t >= cutoff]
                if len(self.restart_times) >= 3:
                    self.give_up = True
                    self.alert("bulk_restart_x3", "bulk_gen 一小时内已被拉起 3 次还在掉，停止自动重启")
                else:
                    restart_bulk()
                    self.restart_times.append(time.time())
                    log("WARN bulk_gen 进程不在，已自动重启（本小时第 %d 次）" % len(self.restart_times))
                    self.alert("bulk_restart", "bulk_gen 进程掉了，已自动重启（本小时第 %d 次）" % len(self.restart_times), cooldown=120)

        # 日志增长 / 卡住
        lines = self.read_new_lines()
        if lines:
            self.handle_lines(lines)
        idle = time.time() - max(self.log_mtime, self.last_line_at or 0)
        self.log_mtime = os.path.getmtime(BULK_LOG) if os.path.exists(BULK_LOG) else self.log_mtime

        # 失败与跳过
        if len(self.fail_times) >= 2:
            self.alert("fail2", "最近 15 分钟有 %d 次任务失败，疑似显存/服务问题（可看 gen_guard.py 归因）" % len(self.fail_times))
        if len(self.skip_times) >= 3:
            self.alert("skip3", "最近 15 分钟有 %d 次队列跳过（服务有 blockers：%s）" % (len(self.skip_times), ";".join(blockers) or "未知"))
        if len(self.slow_times) >= 2:
            self.alert("slow", "最近 15 分钟有 %d 张单张超过 300 秒（疑似内存换页/性能降级）" % len(self.slow_times))

        # 分级异常
        if len(self.recent_classes) >= 6:
            nones = sum(1 for c in self.recent_classes if c in ("None", "none", "NONE"))
            if nones >= 4:
                self.alert("class_none", "最近 8 张里 %d 张 class=None，生成/分类可能异常" % nones)

        # 卡住判定：进程在、但日志 12 分钟没动静
        stall_sec = self.args.stall_min * 60
        if bulk_alive and idle > stall_sec and not os.path.exists(BULK_STOP):
            self.alert("stall", "出图日志 %d 分钟没动静（进程在但疑似卡住），当前：%s" % (self.args.stall_min, self.current_label), cooldown=1800)

        # 心跳（10 分钟一次）
        if time.time() - self.last_heartbeat >= 600:
            self.last_heartbeat = time.time()
            recent = self.last_ok_at and "%d 秒前" % (time.time() - self.last_ok_at) or "本次监视内还没有"
            log(
                "HEARTBEAT pid=%s 进程=%s 出图累计=%d(监视内+%d) 最近OK=%s 当前=%s[%s] VRAM余=%.1fG MEM余=%.1fG 引擎=%s 队列=%s"
                % (
                    ",".join(str(p) for p in self.bulk_pids) or "-",
                    "on" if bulk_alive else "off",
                    self.total_ok, self.ok_since, recent,
                    self.current_label, self.current_idx,
                    vfree / GIB, avail / GIB,
                    eng.get("state"), eng.get("queued"),
                )
            )

        # 状态文件
        write_json(STATUS, {
            "running": self.running,
            "started_at": datetime.fromtimestamp(self.started).strftime("%Y-%m-%dT%H:%M:%S"),
            "updated_at": datetime.now().strftime("%Y-%m-%dT%H:%M:%S"),
            "bulk_pids": self.bulk_pids,
            "bulk_alive": bulk_alive,
            "total_ok": self.total_ok,
            "ok_since_monitor": self.ok_since,
            "last_ok_at": datetime.fromtimestamp(self.last_ok_at).strftime("%Y-%m-%dT%H:%M:%S") if self.last_ok_at else None,
            "current_label": self.current_label,
            "current_idx": self.current_idx,
            "engine_state": eng.get("state"),
            "queued": eng.get("queued"),
            "blockers": blockers,
            "vram_free_gib": round(vfree / GIB, 2),
            "mem_available_gib": round(avail / GIB, 2),
            "fail_15min": len(self.fail_times),
            "skip_15min": len(self.skip_times),
            "slow_15min": len(self.slow_times),
            "last_seconds": self.last_seconds,
            "recent_classes": self.recent_classes,
            "alert": (time.time() - self.last_alert_ts) < 1800,
            "alert_active": (time.time() - self.last_alert_ts) < 1800,
            "last_alert": self.alerts[-1] if self.alerts else None,
        })

    def write_final(self, reason):
        self.running = False
        try:
            data = {}
            if os.path.exists(STATUS):
                with open(STATUS, "r", encoding="utf-8") as f:
                    data = json.load(f)
            data.update({
                "running": False,
                "updated_at": datetime.now().strftime("%Y-%m-%dT%H:%M:%S"),
                "stopped_reason": reason,
            })
            write_json(STATUS, data)
        except Exception:  # noqa: BLE001
            pass

    def run(self):
        log("=== 监视启动 pid=%d interval=%ss hours=%s stall=%smin restart=%s bulk_stop=%s ==="
            % (os.getpid(), self.args.interval, self.args.hours or "inf",
               self.args.stall_min, not self.args.no_restart, os.path.exists(BULK_STOP)))
        while True:
            if os.path.exists(MON_STOP):
                log("检测到 bulk_monitor.stop，监视退出")
                self.write_final("monitor_stop")
                return
            if os.path.exists(BULK_STOP):
                log("检测到 bulk_gen.stop（主人主动停队列），监视退出")
                self.write_final("bulk_stop")
                return
            if self.args.hours and (time.time() - self.started) > self.args.hours * 3600:
                log("达到监视时长上限 %.1f 小时，退出" % self.args.hours)
                self.write_final("hours_limit")
                return
            try:
                self.sample()
            except Exception as exc:  # noqa: BLE001
                log("WARN 巡检异常：%r" % (exc,))
            time.sleep(self.args.interval)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--interval", type=int, default=60)
    ap.add_argument("--hours", type=float, default=24)
    ap.add_argument("--stall-min", type=int, default=12)
    ap.add_argument("--no-restart", action="store_true")
    ap.add_argument("--dry-once", action="store_true")
    args = ap.parse_args()

    mon = Monitor(args)
    if args.dry_once:
        mon.sample()
        mon.running = False
        try:
            with open(STATUS, "r", encoding="utf-8") as f:
                print(json.dumps(json.load(f), ensure_ascii=False, indent=2))
        except OSError:
            pass
        return
    mon.run()


if __name__ == "__main__":
    main()
