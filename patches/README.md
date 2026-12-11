# stable-diffusion.cpp 本地补丁

`stable-diffusion-cpp-16bit.patch` 是 `native/stable-diffusion.cpp` 工作区相对其
`HEAD`（`59be96e`，上游 `0518b34`）的完整改动。
文件为 UTF-8 文本、LF 换行，可直接阅读与 diff。

## 改动范围

| 区域 | 文件 | 内容 |
|---|---|---|
| 公共 API | `include/stable-diffusion.h`、`src/stable-diffusion.cpp` | 16 bit 图像生成入口与结果字段 |
| 生成管线 | `src/pipeline/image.cpp`、`src/pipeline/generation.h` | VAE 浮点样本 → uint16 → PNG16 |
| 图像运行时 | `src/runtime/image_u16.cpp`、`src/runtime/image_u16.h` | uint16 图像缓冲与转换 |
| 预处理 | `src/runtime/preprocessing.hpp` | 16 bit 输入/参考图的处理 |
| 模型管理 | `src/model_manager.cpp`、`src/model_manager.h` | 组件权重与 16 bit 上下文 |
| 工具函数 | `src/core/util.cpp`、`src/core/util.h` | 字节/通道辅助 |
| 服务端 | `examples/server/async_jobs.cpp`、`routes_models.cpp`、`routes_sdcpp.cpp`、`runtime.h`、`CMakeLists.txt` | 任务结果位深、模型能力、路由 |
| 示例/测试 | `examples/common/png16.cpp`、`examples/common/png16.h` | PNG16 写入辅助 |

## 应用

```bash
git clone https://github.com/leejet/stable-diffusion.cpp
cd stable-diffusion.cpp
git checkout 0518b34
git apply --check /path/to/stable-diffusion-cpp-16bit.patch
git apply /path/to/stable-diffusion-cpp-16bit.patch
```

补丁包含新增文件，因此用 `git apply` 而不是 `patch`。

## 说明

- 本仓库不包含 `native/`、`runtime/` 与模型权重，需按 README 自行构建。
- 补丁基于上述上游快照；升级上游后可能需要手工解决冲突。
- 构建产物 `build-cpu/`、`.git/` 均未包含在补丁中。
- 在当前工作区可用 `git apply --check --reverse` 验证补丁与改动一致。

## 常驻权重运行库

开启「权重常驻」时，工作台从 `runtime/stable-diffusion.cpp/resident/` 启动服务，向子进程设置 `SD_RESIDENT_WEIGHTS_ONLY=1`。启动参数 `--eager-load --params-backend cpu,diffusion=cuda0` 将基础模型权重预读到指定设备。容量不足时，模型管理器可以回收工作区和重复的计算副本，随后仍不足则返回失败。此模式不把已驻留权重逐出到模型文件。

应用本补丁并使用项目现有的动态 GGML 配置构建后，将配套 `sd-server.exe` 和生成的 `stable-diffusion.dll` 放入上述 `resident/` 子目录。CUDA、GGML 及其它公共运行库从父目录加载。启动普通模式和放大工具时仍使用各自原有的运行库。首次预读、输出保存和 Windows 自身的分页属于独立的磁盘活动。
