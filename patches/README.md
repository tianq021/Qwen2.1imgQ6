# stable-diffusion.cpp 本地补丁

`stable-diffusion-cpp-16bit.patch` 是 `native/stable-diffusion.cpp` 工作区相对其
`HEAD`（`59be96e`，上游 `0518b34`）的完整改动，共 **18 个文件、698 行新增、28 行删除**。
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
