# Private story-analysis pipeline
A resumable coordinator for authorized comic pages: normal reader navigation → verified page files → overlapping regions → OCR → grounded visual observations → separate image embeddings → cited summaries and provisional entity records. The live fitness game does not load these models or automatically adopt their outputs.

The requested end chapter is a discovery limit, not proof that chapter 210 exists. The selected translation is fixed by group ID; duplicate editions are preserved for review. The first inspected source chapter had 50 reader pages. Page images, detected regions and character crops are different counts; no 400,000-image total has been established.

## Current implementation

- Browser-visible edition filtering, pagination and reader page controls through Playwright. No opaque API response decoding, login bypass or CAPTCHA circumvention.
- HTTPS/host checks; maximum image bytes, pixels, chapter pages and total corpus bytes; disk reserve before staging.
- Private raw-page archive with SHA256, source URL, edition, original page order and permission note. No page deletion. Generated scratch crops are the only automatic eviction target.
- Tesseract sparse-text OCR baseline with word boxes/confidence. Selected English edition uses installed `eng`; this is not a measured winner over PaddleOCR.
- Existing Ollama vision model, explicitly verified installed and vision-capable before inference. The adapter never pulls a model.
- SigLIP2 worker with pinned revision support, finite unit vectors and atomic `.npy` output. Scene and proposed character crops are independent from OCR. A bounded retrieval index returns candidate matches from earlier/current pages of the same model revision; future chapters are excluded. Similarity does not establish character identity.
- Structured observations with unknown identities, proposed boxes, direct action evidence and uncertainty. All observations remain machine-generated and require review.
- Hierarchical bounded summaries preserving original page/region references; provisional per-chapter entities and persistent continuity records.
- SQLite stage leases with fencing tokens, bounded retries, input/config fingerprints, atomic commits and output-hash verification.
- Supervisor with a localhost-only SSH tunnel, owned child processes, explicit sign-in pause and durable status. It does not stop or replace existing model services.

This version does not establish reliable panel/speaker matching, globally verified character identities or comic-specific accuracy. Structured validation checks schema, references and coverage; it does not prove a model's interpretation is true. Existing outputs must be reviewed before becoming canonical story/NPC/game rules.

## Setup and commands

Use Python 3.11+ with `requirements-core.txt`, the project's existing Node/Playwright installation, Chrome (or a configured bundled browser), and Tesseract with the selected language installed. Keep data, browser state and model caches outside this repository. The example config deliberately uses paths that must be replaced.

```sh
python3 -m venv /absolute/private/story-runtime
/absolute/private/story-runtime/bin/python -m pip install -r pipelines/story_ingest/requirements-core.txt
```

For optional embeddings, use a separate Torch-capable runtime and `requirements-embedding.txt`; do not replace another project's CUDA packages. Pin the checkpoint revision in config after resolving it. Quantization and preprocessing changes require their own pilot records.

```sh
node pipelines/story_ingest/source.mjs login --config /absolute/private/config.json
python3 pipelines/story_ingest/runner.py catalog --config /absolute/private/config.json
python3 pipelines/story_ingest/runner.py run --config /absolute/private/config.json --start 1 --chapter-limit 1 --max-pages 3
python3 pipelines/story_ingest/runner.py status --config /absolute/private/config.json
python3 pipelines/story_ingest/prepare_encoder.py --config /absolute/private/config.json
python3 pipelines/story_ingest/supervise.py --config /absolute/private/config.json
```

The supervisor stages at most two initial chapters while encoder preparation runs. Analysis starts after the encoder smoke test has produced its configured readiness receipt. Set `embedding.ready_file` to that private receipt path. Source staging and analysis use a corpus lock, so two coordinators cannot run the same worker.

The login command opens a dedicated normal browser profile. Sign in manually and close it; credentials are not inspected or logged. The profile must not be simultaneously open in another process. The supervisor waits for this explicit browser-session update when source access is required. HTTP 401/403 or a sign-in modal must stop the source stage. Do not repeatedly retry an access gate. Respect rate-limit backoff and any source policy.

Without `--max-pages` and `--chapter-limit`, the run processes all available selected-edition chapters up to the configured end. Pilot receipts retain partial coverage and cannot claim full-chapter completion. An unavailable chapter is reported rather than fabricated or silently substituted with another translation.

Run the supervisor with process management appropriate to the machine; its logs and PIDs are in the private data root. On macOS it inhibits idle sleep only while the worker is active. A Mac coordinator needs the Mac running and the VPN/model connection available. This is not an autonomous server browser deployment: no Node/Chromium runtime was available on the inspected model server.

## Automation, browser choice and heat

```sh
python3 pipelines/story_ingest/control.py start  --config /absolute/private/config.json
python3 pipelines/story_ingest/control.py status --config /absolute/private/config.json
python3 pipelines/story_ingest/control.py stop   --config /absolute/private/config.json
```

`start` detaches the supervisor, which then runs unattended: tunnel, catalogue, two-chapter prefetch, then chapter-by-chapter download, OCR, visual observation, embedding, retrieval and cited summaries. `stop` signals only a process that holds this corpus lock and is verifiably this supervisor. `status` separates staged pages, analyzed pages and fully processed chapters.

Set `browser_executable` to use another installed Chromium-based browser such as Brave; it takes precedence over `browser_channel`. Use a dedicated `browser_profile`: an everyday browser's sign-in does not carry over, so run `source.mjs login` once for the dedicated profile. Set `browser_headless` to `false` only if a visible window is required.

Set `embedding.background` to `true` on a Mac laptop to schedule the encoder on efficiency cores; it is slower and much cooler. Lower `embedding.threads` and `ocr` load before raising any limit.

## Split run: laptop downloads, server computes

Use this when the model server has no working browser path to the source. The laptop performs only the normal browser download; OCR, visual observation, embeddings, summaries and storage run on the server.

```sh
# on the server, from the deployed code folder, inside tmux
CUDA_VISIBLE_DEVICES=<free gpu> python runner.py analyze --config /server/private/server-config.json
# on the laptop (config contains a "remote" block, so start launches feeder.py)
python3 pipelines/story_ingest/control.py start --config /absolute/private/config.json
```

The laptop `remote` block needs `alias`, `app`, `root`, `config`, `python`, `max_buffer`, `poll_seconds` and `keep_local_pages`. A chapter is admitted by the server only after it re-verifies every page hash (`accept`); with `keep_local_pages: false` the laptop copy is removed only after that. The server never downloads. `analyze` processes chapters in story order and waits for the next one.

If the source asks for sign-in, the feeder opens the dedicated browser window once and resumes after it is closed. A release the listing refuses to show can be tolerated only through `max_unlisted_releases`, and only while chapters 1 to the newest are contiguous; the catalogue records the gap. `source.mjs finalize` rebuilds the catalogue from saved discovery without contacting the source.

A human-verification challenge (for example a firewall CAPTCHA) is a hard stop for downloading, not a pause: neither solve it on the script's behalf nor retry against it. Use file import.

## Importing files instead of downloading

When the source refuses the automated browser, stop: do not retry in a loop or disguise the browser. Chapter files you are entitled to use can be imported from a folder containing one folder or `.cbz`/`.zip` per chapter (the last number in each name is the chapter):

```sh
python3 pipelines/story_ingest/importer.py --config /absolute/private/config.json --from /absolute/private/chapter-files
```

Set `remote.download` to `false` so the feeder only ships imported chapters and never contacts the source. Imported manifests are labelled `operator_supplied_files`; they are not evidence of a particular web edition.

## Outputs and retention

```text
private-data-root/
  config.json
  catalog-progress.json        # incomplete discovery checkpoint
  catalog.json                 # verified complete selected-edition catalogue
  entries/
  chapters/<chapter-key>/
    source.json
    pages/                     # original source files, retained
    analysis/page-0001/
      ocr-000.json
      vision-000.json
      embedding-000-scene.npy
      page.json
    summary-stage.json
    summary.json
    entities.json
    validation.json
  continuity.json
  checkpoints.sqlite
  status.json
  supervisor.json
  pipeline.log
  scratch/                     # generated crops only
```

Raw files stay on the coordinator because the model server's shared disk is nearly full. The active scratch window is one chapter; crops are removed only after its receipts and evidence are durably committed. Original pages remain recoverable. Four GiB corpus and eight GiB free-space reserve are current conservative defaults, not estimates of total series size. Hitting either pauses work; it does not delete source pages.

## Model choice and research

The practical live candidate is the already-installed quantized 27B vision model. A 72B text service is unsuitable for image input and is left untouched. Benchmark alternatives on held-out comic pages before claiming a winner:

- [Qwen3.8-27B](https://huggingface.co/Qwen/Qwen3.8-27B) and [Gemma 4 31B IT](https://huggingface.co/google/gemma-4-31B-it) are verified current multimodal candidates in the requested size range. Existing storage and capacity determine deployment; neither is downloaded by this pipeline automatically.
- [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR) / [PaddleOCR-VL-1.6](https://huggingface.co/PaddlePaddle/PaddleOCR-VL-1.6) are OCR/layout comparisons; [manga-ocr](https://github.com/kha-white/manga-ocr) is relevant to Japanese bubble crops. They are not default dependencies in the live baseline.
- [SigLIP2](https://huggingface.co/google/siglip2-base-patch16-224) supplies retrieval features, not named identities or a character rig.

Comic-specific precedents:

| Primary source | Adopted design insight | Boundary |
| --- | --- | --- |
| [The Manga Whisperer / MAGI](https://arxiv.org/abs/2401.10224) | Separate panels, text, characters, reading order and speaker association | English-manga results do not establish Korean/Chinese/Japanese accuracy |
| [Tails Tell Tales / MAGIv2](https://arxiv.org/abs/2408.00298) | Chapter-wide character bank; distinguish visual clusters from names | Names require evidence and can remain unknown |
| [From Panels to Prose / MAGIv3](https://arxiv.org/abs/2503.23344) | Structured evidence before narrative synthesis | [Repository](https://github.com/ragavsachdeva/magi) and [model](https://huggingface.co/ragavsachdeva/magiv3) have research/noncommercial usage conditions; optional adapter only |
| [MangaParser, CyberAgent, Japan](https://arxiv.org/html/2611.34006v1) | Persistent story memory, local crop inspection and selective review | Experiments supply oracle text/boxes; not an end-to-end raw-page OCR result |
| [Manga109Dialog, University of Tokyo](https://arxiv.org/abs/2306.17469) | Speaker/text association needs its own evaluation | Dataset/content permissions are separate from model code |
| [Long-strip segmentation, ETRI, Korea](https://ksp.etri.re.kr/ksp/article/read?id=73401) | Preserve local high-resolution detail plus global strip context | Segmentation is not plot understanding |
| [Faithful comic reasoning, Duke Kunshan University, China](https://arxiv.org/html/2601.02991v2) | Preserve visual/text/social cues and evaluate unsupported reasoning | Training study; not a necessary first-run dependency |

No complete MAGI/parser implementation or paper benchmark result is claimed. Later adapters should be adopted only when their licence, runtime and held-out improvements justify them. The rollout order is functional pilot → held-out OCR/order/entity/factuality assessment → bounded series queue → review → game integration.

## Verification

```sh
python3 -m unittest discover -s pipelines/story_ingest -p 'test_*.py'
node --check pipelines/story_ingest/source.mjs
```

Offline tests cover leases/fencing, bounded retry, corrupt/missing outputs and vectors, image tiling, malformed boxes, invented evidence IDs, manifest coverage/identity/hash/path checks, backend model checks and synthesis budgets. Actual inference and source-access receipts are private runtime evidence, not part of CI or the public repository.

## Long run from files on disk

Set `remote.download` to `false` and `remote.import_from` to a folder holding one CBZ/ZIP per chapter. The feeder takes the earliest chapter that is present and settled (`remote.quiet_seconds`, default 120), so gaps and half-written files are skipped until they arrive. The server analyses the earliest transferred, unfinished chapter and never waits on a gap.

Enable MAGIv2 dialogue reading with a `magi` block (`enabled`, `python`, `cache_dir`, `revision`, `device`, `timeout`). Keep `tile_height` at no more than twice the page width. MAGIv2 is for private noncommercial research only.

### Two passes

1. `runner.py story` reads dialogue with MAGI and writes `chapters/<key>/story.json`, `dialogue.json` and `story-bible.json` (five-chapter arcs) without sending images to the vision model. It exits after `story_idle_polls` (default 30) empty polls.
2. `runner.py analyze` then runs the full vision, embedding and summary analysis, reusing the MAGI readings.
