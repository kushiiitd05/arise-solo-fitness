# Choose models by task

An image encoder outputs features/embeddings. Producing readable text additionally needs an OCR recognizer or a language decoder. Retrieving a similar-looking crop is not the same task as reading its dialogue, identifying its named character, recovering its rig or summarizing a chapter.

The candidates below were checked against primary project/model pages on 1 December 2026. Refresh availability, licence, input limits and runtime support before installing weights in a future task. These are pilot candidates, not a measured ranking on comics.

| Task | Candidate starting point | What to measure |
| --- | --- | --- |
| Dialogue and text boxes | PP-OCRv5 as a specialized baseline; PaddleOCR-VL-1.6 for document/layout parsing | Character/word error, missed bubbles, tiny/rotated text, multilingual accuracy and reading order |
| Second OCR opinion | DeepSeek-OCR-2 on difficult held-out crops | Independent error reduction versus extra latency/memory; do not majority-vote correlated hallucinations |
| Panel descriptions and event grounding | Qwen3.5-9B for an economical baseline; Qwen3.8-27B for a larger candidate if capacity permits | Action/entity accuracy, unsupported events, speaker ambiguity and cost per accepted observation |
| Visual retrieval | SigLIP2 image/text embeddings | Retrieval precision on the actual art style, outfits and lookalikes; similarity is not identity proof |
| Chapter/arc synthesis | A selected text-capable model using cited OCR/visual facts; the chosen VLM's text path can be a baseline | Fact coverage, unsupported assertions, contradictions and source-reference correctness |
| 2D rigging and animation | Layer separation, pivots, drawing/rigging tools and the target renderer | Seams, silhouette, foot contact, state transitions and frame time; no text encoder substitutes for this work |

## Primary sources

- [PaddleOCR and PP-OCRv5](https://github.com/PaddlePaddle/PaddleOCR)
- [PaddleOCR-VL-1.6](https://huggingface.co/PaddlePaddle/PaddleOCR-VL-1.6)
- [DeepSeek-OCR-2](https://github.com/deepseek-ai/DeepSeek-OCR-2)
- [Qwen3.5-9B](https://huggingface.co/Qwen/Qwen3.5-9B)
- [Qwen3.8-27B](https://huggingface.co/Qwen/Qwen3.8-27B)
- [SigLIP2 So400m](https://huggingface.co/google/siglip2-so400m-patch14-384)

## Evaluation and routing

Choose a small authorized corpus and keep held-out labels. Use the same crops, source order and output schema across candidates; retain raw model output internally and validated structured output separately. Compare critical failure rates as well as throughput. A fluent summary can still misread a name or invent an action.

Start with one OCR system, one VLM and optional retrieval. Escalate ambiguous regions only when measured quality improves. Run complementary OCR/VLM checks on the same evidence; do not feed one model's unsupported guess into several others and treat agreement as corroboration.

Pin model weights/revision, processor, prompt schema and crop settings for a run. Resize/tile long pages deliberately: shrinking an entire scroll to a small square may erase the text. Preserve global page coordinates and reconcile overlaps.

Inspect available server GPU/VRAM, RAM, disk and active jobs before launching. Estimate weights plus image/context/KV-cache overhead; nominal parameter count is not a memory reservation. Quantization, batching and image resolution can affect accuracy and must be included in the pilot record. Load stages sequentially when co-residency would displace another job.

For Apple Silicon, verify the selected checkpoint's actual vision-runtime support, memory and image preprocessing before promising on-device inference. A macOS UI can call a queued server pipeline while keeping fitness rendering responsive. Keep heavy story analysis out of the live workout animation loop.

Report what was verified from model cards, what was actually run, and what remains untested. Never describe a candidate as the best for manhwa solely because of its publisher's document or general-VQA benchmark.
