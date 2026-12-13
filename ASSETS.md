# ArchPrep 资源与复现

## 题目与讲义

本地原题、题图、原卷与开源资料沿用既有目录，来源及许可见 [原始声明](data/knowledge/ATTRIBUTION.md) 与 [CC BY-SA 4.0](data/knowledge/LICENSE)。网站为学习方便补回了英语共用材料，按专题分组并重新排版。原创题来自项目说明中“企业知识库检索降级”的练习情境，均以原创标记展示。

## 本地语义模型

[BAAI/bge-small-zh-v1.5](https://huggingface.co/BAAI/bge-small-zh-v1.5) 的 [Xenova ONNX 量化版本](https://huggingface.co/Xenova/bge-small-zh-v1.5/tree/75c43b069aac4d136ba6bc1122f995fedcfd2781)，置于 `data/models/bge/`。下载原仓库的 `onnx/model_quantized.onnx`、`tokenizer.json` 和 `tokenizer_config.json` 后均放在该目录的顶层。模型 SHA-256 为 `15b717c382bcb518ba457b93ea6850ede7f4f1cd8937454aa06972366cd19bcc`。使用 CPU 计算句向量，仅用于辅助检索和要点匹配。

## 首页插画

以内置 ImageGen 生成，保存为 [public/mountains.png](public/mountains.png)。完整提示词如下。

> A very wide 3:1 panoramic illustration, edge to edge artwork for a quiet premium Chinese study journal. A gorgeous hand painted contemporary Chinese shanshui ink and gouache landscape on warm ivory rice paper, with restrained tactile printed grain. Spacious, sophisticated, poetic, elegant, calm. The left 35% of the entire canvas is almost blank pale ivory mist, negative space. A river meanders into the distance. On the RIGHT at 76% across, the clear main focal point is one elegant classically Chinese three story open pagoda pavilion with dark forest-teal gracefully upswept tiled roofs, tiny red ochre pillars, finely drawn architectural details, standing just above a rocky ledge nestled in intricate windswept pine trees. Right edge rich deep pine green mountains, painterly and highly detailed layered silhouettes of trees. Many overlapping layers of distant jade green and pale celadon mountain peaks melt into milky ivory mist in the middle and fade gently away to the left, a little flock of five tiny calligraphic dark birds flying near the center and a single flat soft vermilion orange circular sun in the pale sky at 59% across. One tiny boat with a boatman on the still water. Distinct dark emerald and muted teal tones, subtle golden peach highlights. Keep sun, birds and pagoda within the middle 75% vertically. Contemporary Chinese editorial cover art. NO text, NO lettering, no stamps or seals, no border, no graphic elements, no interface, no typography.
