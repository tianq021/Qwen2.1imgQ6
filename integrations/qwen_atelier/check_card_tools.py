"""Run with the MCP Python. All writes target the app's disposable sample gallery."""
from pathlib import Path
import asyncio
import base64
import hashlib
import json
import os
import re
import subprocess
import sys
import time

HERE = Path(__file__).resolve().parent
STUDIO = HERE.parents[1]


def test_host():
    sys.path.insert(0, str(STUDIO / "tests"))
    from run_gallery_actions_check import TestServer
    (STUDIO / ".tmp").mkdir(exist_ok=True)
    host = TestServer()
    try:
        print(json.dumps([host.server_address[1], host.temp.name]), flush=True)
        subprocess.run([sys.argv[2], "-B", str(Path(__file__).resolve()), "--client",
                        str(host.server_address[1]), host.temp.name, sys.argv[3]],
                       cwd=HERE, check=True, timeout=125)
    finally:
        host.shutdown()
        host.server_close()


async def check(port, temp, web):
    import httpx
    from PIL import Image
    from mcp import ClientSession, StdioServerParameters
    from mcp.client.stdio import stdio_client
    url = f"http://127.0.0.1:{port}"
    assert port != "17860" and temp.resolve().parent == (STUDIO / ".tmp").resolve()
    assert temp.name.startswith("gallery-data-")
    code = """
import sys, server
from pathlib import Path
server.BASE = sys.argv[1]
server.PORT = int(server.BASE.split(':')[-1])
server.STUDIO_ROOT = Path(sys.argv[2])
server.CARD_WEB = Path(sys.argv[3])
server.mcp.run(transport='stdio')
"""
    params = StdioServerParameters(command=sys.executable, cwd=HERE, env={**os.environ, "PYTHONUTF8":"1"},
                                  args=["-B", "-c", code, url, str(temp), web])
    async with stdio_client(params) as (reader, writer), ClientSession(reader, writer) as client:
        await client.initialize()
        schema = {tool.name:tool for tool in (await client.list_tools()).tools}
        assert {"card_options", "create_card"} <= set(schema)
        for key in ("generate_image", "generate_loop"):
            assert "card_size" in schema[key].inputSchema["properties"]
        assert schema["create_card"].inputSchema["required"] == ["image_id"]
        async def call(name, fail=False, **args):
            reply = await client.call_tool(name, args)
            assert bool(reply.isError) == fail, str(reply.content)[:500]
            if not fail:
                return reply.structuredContent or json.loads(reply.content[0].text)

        options = await call("card_options")
        print("MCP", len(schema), {k:len(options[k]) for k in ("presets","frame","pattern","effect","palette")})
        images = (await call("image_history"))["images"]
        assert len(images) == 2
        image_id = images[0]["id"]
        get = lambda endpoint: httpx.get(url + "/api/" + endpoint, trust_env=False).raise_for_status().json()
        assert get("cards") == []
        assert not (temp / "幻彩卡片").exists()
        for invalid in (dict(frame="不存在"), dict(preset="不存在"), dict(intensity=180),
                        dict(caption="行\n"*7+"行"), dict(save_to_album="false"), dict(zoom=4)):
            await call("create_card", fail=True, image_id=image_id, **invalid)
        await call("create_card", fail=True, image_id="../fake")
        await call("create_card", fail=True, image_id="0"*32)
        assert not (temp / "幻彩卡片").exists()
        start = time.monotonic()
        card = await call("create_card", image_id=image_id, title="星海</title>", caption="第一行\n第二行",
                          preset="夜航", effect="猫猫探头", frame="月光蕾丝", pattern="月下猫影",
                          palette="jade", intensity=134, fit="contain", x=32, y=56, zoom=1.1)
        print("Export took", round(time.monotonic()-start, 2), "s")
        assert card["status"] == "exported" and card["album_id"] is None
        assert get("cards") == []
        paths = {k:Path(v) for k,v in card["files"].items()}
        assert set(paths) == {"卡面.png","卡背.png","双面预览.png","互动卡片.html","参数.json"}
        assert all(p.is_file() and p.parent == Path(card["path"]) for p in paths.values())
        snapshot = json.loads(paths["参数.json"].read_text("utf8"))
        layout = card["layout"]
        assert snapshot["layout"] == layout
        assert (layout["frame"],layout["pattern"],layout["effect"],layout["palette"]) == ("lace","cat","peek","jade")
        assert layout["show_front_title"] is False and layout["intensity"] == 134
        html = paths["互动卡片.html"].read_text("utf8")
        assert image_id not in html and "image_sha256" not in html and str(temp) not in html
        assert "星海&lt;/title&gt;" in html
        import io
        pngs = re.findall(r"data:image/png;base64,([a-zA-Z0-9+/=]+)", html)
        assert len(pngs) == 2
        with Image.open(paths["双面预览.png"]) as preview:
            assert preview.size == (2048,1536)
            for i, side in enumerate(["卡面.png", "卡背.png"]):
                with Image.open(paths[side]) as image, Image.open(io.BytesIO(base64.b64decode(pngs[i]))) as embedded:
                    assert image.size == (1024,1536)
                    pixels = image.convert("RGBA").tobytes()
                    assert pixels == embedded.convert("RGBA").tobytes()
                    assert pixels == preview.crop((i*1024,0,i*1024+1024,1536)).convert("RGBA").tobytes()
        offline = """
const {launch} = require('./card_renderer.cjs');
(async()=>{
  const browser=await launch();
  try {
    const p=await browser.newPage({offline:true});
    p.setDefaultTimeout(4500);
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.goto(process.argv[1]);
    if(await p.inputValue('#effect')!=='peek') throw Error('wrong effect');
    await p.click('#reverse');
    if(!await p.evaluate(()=>card && typeof card.flip === 'function')) throw Error('viewer missing');
    await p.click('#next');
    if(await p.inputValue('#effect')==='peek') throw Error('failed effect switch');
    await p.click('#reset');
    if(errors.length) throw Error(errors.join(' '));
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
"""
        subprocess.run(["node","-e",offline,paths["互动卡片.html"].as_uri()], check=True, timeout=20)
        second = await call("create_card", image_id=image_id, title="手动入册", preset="海上星河",
                            show_front_title=True, save_to_album=True)
        assert second["album_id"] and second["status"] == "exported_and_saved"
        assert second["path"] != card["path"] and second["layout"]["frame"] == "tide"
        album = get("cards")
        assert len(album)==1 and album[0]["id"]==second["album_id"] and album[0]["show_front_title"]
        original = Path(get("images/" + image_id)["path"])
        assert hashlib.sha256(original.read_bytes()).hexdigest()==layout["image_sha256"]
        other = images[1]["id"]
        Path(get("images/" + other)["path"]).write_bytes(b"changed temporary file")
        await call("create_card", fail=True, image_id=other)
        assert len(list((temp/"幻彩卡片").iterdir())) == 2 and get("cards")==album
        print("PASS: validation, album opt-in, PNG pixels, offline flip/effect, source integrity and stale rejection")


if __name__ == "__main__":
    if sys.argv[1:2] == ["--host"]:
        test_host()
    elif sys.argv[1:2] == ["--client"]:
        asyncio.run(check(sys.argv[2], Path(sys.argv[3]), sys.argv[4]))
    else:
        web = Path(sys.argv[1]).resolve() if len(sys.argv)>1 else STUDIO/"web"
        subprocess.run([os.environ.get("ATELIER_PYTHON", str(STUDIO/".venv/Scripts/python.exe")), "-B", str(Path(__file__).resolve()),
                        "--host", sys.executable, str(web)], check=True)
