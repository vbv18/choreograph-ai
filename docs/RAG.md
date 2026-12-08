# PDF RAG

This guide explains how Choreograph AI answers questions about an uploaded PDF. It covers each stage in turn: reading the file, chunking, embeddings, the vector database, retrieval and the final answer. For each stage it describes what the code does today, why, and what could be done better.

It assumes no earlier knowledge of RAG. Technical words are explained in the [glossary](#glossary).

**On this page**

- [What RAG is and why it is used](#what-rag-is-and-why-it-is-used)
- [The pipeline at a glance](#the-pipeline-at-a-glance)
- [1. Reading the PDF](#1-reading-the-pdf)
- [2. Chunking](#2-chunking)
- [3. Embeddings](#3-embeddings)
- [4. The vector database](#4-the-vector-database)
- [5. Retrieval](#5-retrieval)
- [6. Generating the answer](#6-generating-the-answer)
- [Routing and follow-up questions](#routing-and-follow-up-questions)
- [Failure handling and cost](#failure-handling-and-cost)
- [Evaluation](#evaluation)
- [Improvement plan](#improvement-plan)
- [Glossary](#glossary)

---

## What RAG is and why it is used

RAG stands for **retrieval-augmented generation**. Instead of giving an AI model a whole document, the app first *retrieves* the few passages related to the question, then asks the model to *generate* an answer from only those passages.

This approach has three advantages over sending the whole PDF:

| Reason | Explanation |
|---|---|
| **Size** | A long PDF can be larger than the amount of text a model accepts in one request. |
| **Cost and speed** | Models charge by the amount of text sent. Five short passages cost far less than 200 pages. |
| **Grounding** | When the model sees only the relevant passages and is told to answer from them, it is less likely to invent facts. |

The main risk is the reverse: if retrieval misses the right passage, the model cannot answer well, however good it is. **The quality of a RAG system is mostly decided by the quality of its retrieval.**

## The pipeline at a glance

The work happens in two phases. **Ingestion** runs when a PDF is uploaded. **Querying** runs for every question.

```mermaid
flowchart LR
    subgraph Ingestion["Ingestion (on upload)"]
        P["PDF file"] --> T["Extract text<br/>pdf-parse"]
        T --> C["Split into chunks<br/>1,000 chars, 250 overlap"]
        C --> E1["Embed each chunk<br/>gemini-embedding-001"]
        E1 --> Q[("Qdrant collection<br/>pdf-&lt;conversationId&gt;")]
    end
    subgraph Querying["Querying (every question)"]
        U["Question"] --> E2["Embed the question"]
        E2 --> S["Find the 5 closest chunks<br/>cosine similarity"]
        Q --> S
        S --> L["Model answers from<br/>those 5 chunks"]
        L --> A["Answer"]
    end
```

| Stage | File |
|---|---|
| Agent entry point | [`agent/src/agents/pdf.rag.agent.js`](../server/services/agent/src/agents/pdf.rag.agent.js) |
| Text extraction, chunking, retrieval | [`agent/src/utils/rag.js`](../server/services/agent/src/utils/rag.js) |
| Chunking settings | [`agent/src/config/text-splitter.js`](../server/services/agent/src/config/text-splitter.js) |
| Embedding model | [`agent/src/config/embeddings.js`](../server/services/agent/src/config/embeddings.js) |
| Vector database | [`agent/src/config/vectorDB.js`](../server/services/agent/src/config/vectorDB.js) |
| Answer instructions | `pdfRAG` in [`services/lib/prompts.js`](../server/services/lib/prompts.js) |
| Cleanup on delete | [`chat/src/controllers/conversation.controller.js`](../server/services/chat/src/controllers/conversation.controller.js) |

---

## 1. Reading the PDF

### What is done

Uploads arrive through Multer, which saves each file to a temporary folder. Only PDFs and images are accepted, up to 20 MB each. The library `pdf-parse` (version 2) then reads each PDF:

```js
const pdf = new PDFParse({ data });
const { text } = await pdf.getText();
```

Several PDFs uploaded together are read in parallel. Files that give no text are skipped. The temporary files are deleted when the request ends.

### Limitations

| Limitation | Effect |
|---|---|
| **Page numbers are lost as data** | `getText()` also returns a `pages` list with each page's number, but the code keeps only the joined `text`. pdf-parse adds a marker such as `-- 3 of 10 --` at the end of each page. Those markers end up inside chunks as plain text, not as data the app can use. |
| **No OCR** | A scanned PDF is a picture of text, so it gives no text at all. The request fails (and is not charged). |
| **Layout is flattened** | Tables, columns, headers and footers become one stream of text. A table row can be split from its column names. Repeated headers and footers add noise to many chunks. |
| **Images and charts are ignored** | Only text is read. |
| **Each file is not named** | Chunks do not record which file they came from. With two PDFs, the answer cannot say which one a fact came from. |

### What could be better

- Keep the `pages` list and store the **page number and file name** with every chunk. This enables citations such as *"(report.pdf, page 12)"*.
- Detect PDFs with little or no text and run **OCR** on them, either with Tesseract or with Gemini, which can read page images.
- Use a layout-aware parser (for example Unstructured, LlamaParse or Docling) when tables matter. These tools return tables and headings as separate elements.
- Remove repeated headers, footers and page markers before chunking.

---

## 2. Chunking

Chunking means cutting the text into small pieces. Each piece is embedded and searched separately, so the size and the boundaries of the chunks decide what retrieval can find.

### What is done

```js
new RecursiveCharacterTextSplitter({ chunkSize: 1000, chunkOverlap: 250 });
```

| Setting | Value | Meaning |
|---|---|---|
| Method | Recursive character splitting | Tries to split at paragraph breaks (`\n\n`) first, then line breaks, then spaces and, as a last resort, between characters |
| Chunk size | 1,000 characters | About 150 to 250 words, or roughly 250 tokens of English |
| Overlap | 250 characters (25%) | Each chunk repeats the end of the one before it, so a sentence on a boundary appears whole in at least one chunk |
| Metadata | Line numbers only | LangChain adds `loc.lines.from` and `loc.lines.to`. Page and file are not stored. |

**Why this setup:** it is the standard starting point. It needs no extra model calls and works on any text. A chunk of about 1,000 characters usually holds one idea, and it is small enough for five chunks to fit easily in the answer prompt.

**A rough sense of scale:** a 100-page report holds about 300,000 characters. With a new chunk starting every 750 characters (1,000 minus the 250 overlap), it becomes **about 400 chunks**.

### Chunking strategies compared

| Strategy | How it works | Strengths | Weaknesses |
|---|---|---|---|
| **Fixed size** | Cut every N characters | Simplest | Cuts through sentences and words |
| **Recursive character** *(used)* | Cut at the largest natural break that keeps the chunk under N | Respects paragraphs, cheap, predictable | Size is in characters, not tokens; ignores headings and pages |
| **Token-based** | Same idea, but N counts tokens | Matches how models measure text | Needs a tokenizer |
| **Page-based** | One chunk per page, or split within pages | Natural citations | Pages vary a lot in length |
| **Structure-aware** | Split by headings and sections | Chunks follow the document's own logic, and the heading can be added to each chunk | Needs a parser that finds headings |
| **Semantic** | Start a new chunk where the topic changes, measured with embeddings | Chunks hold one idea each | Costs embedding calls during ingestion; sizes vary |
| **Parent-child (small-to-big)** | Search small chunks, but send the larger section they belong to | Exact matching *and* enough context for the answer | More storage and logic |

### What could be better

1. **Store page and file metadata** with every chunk (see [Reading the PDF](#1-reading-the-pdf)). This is the most useful single change.
2. **Lower the overlap to 10–15%.** 25% stores and embeds about a third more text than needed. 100 to 150 characters is usually enough to protect boundaries.
3. **Measure in tokens** rather than characters, so chunk sizes match model limits for any language.
4. **Prefix each chunk with its section heading** (for example *"3.2 Refund policy: …"*). A chunk that says only *"This must be done within 30 days"* then still makes sense on its own.
5. **Try parent-child retrieval** for long, structured documents such as contracts and manuals.

The right chunk size depends on the documents and the questions. It should be chosen by testing with an [evaluation set](#evaluation), not by guessing.

---

## 3. Embeddings

An **embedding** is a list of numbers that represents the meaning of a piece of text. Texts with similar meanings get similar lists, even when they use different words. For example, *"How do I get my money back?"* lands close to a chunk about the *"refund policy"*.

### What is done

```js
new GoogleGenerativeAIEmbeddings({ model: "gemini-embedding-001" });
```

| Setting | Value | Notes |
|---|---|---|
| Model | Google `gemini-embedding-001` | A strong general-purpose, multilingual model |
| Dimensions | 3,072 (the model's default) | Not set in code, so the full size is used |
| Task type | Not set | Documents and questions are embedded the same way |
| Batch size | 100 chunks per call (library default) | A 400-chunk PDF needs 4 embedding calls |
| Caching | None | The same file uploaded again is embedded again |

**Why this model:** the project already uses Gemini, so there is one less provider to manage. The model also handles many languages.

### What could be better

- **Set the task type.** Gemini embeddings support `RETRIEVAL_DOCUMENT` for chunks and `RETRIEVAL_QUERY` for questions. Questions and passages are written differently, and the model is trained to match the two when told which is which. This usually improves retrieval for a one-line change. It needs two embedding instances: one for ingestion, one for queries.
- **Use fewer dimensions.** The model supports 768 or 1,536 dimensions with only a small loss in quality. At 768, each vector takes about 3 KB instead of 12 KB, so storage and search cost about a quarter. The size must not change for an existing collection.
- **Cache by file hash.** Store a fingerprint (for example SHA-256) of each uploaded file. If the same file arrives again, skip extraction and embedding.

| Option | When it would be the better choice |
|---|---|
| OpenAI `text-embedding-3-small` / `-large` | When already using OpenAI; also supports smaller dimensions |
| Voyage, Cohere embed | Often strong on retrieval benchmarks; Cohere also offers a reranker |
| Open models (BGE, E5, Nomic) run locally | No per-request cost and no data sent to a third party; needs a server with enough memory or a GPU |

---

## 4. The vector database

A **vector database** stores embeddings and quickly finds the ones closest to a given embedding. Choreograph AI uses **Qdrant**.

### What is done

| Aspect | Current behaviour |
|---|---|
| Collection | One per conversation, named `pdf-<conversationId>` |
| Created | Automatically on the first PDF in a conversation, through LangChain's `fromDocuments` |
| Distance | Cosine similarity (the LangChain default when it creates a collection) |
| Stored with each vector | The chunk text and its line numbers |
| More PDFs later | Added to the same collection |
| Follow-up questions | Reuse the collection through `fromExistingCollection`, with no new upload needed |
| Deletion | The chat service deletes the collection when the conversation is deleted |
| Security | `QDRANT_API_KEY` is sent with every request. The agent's LangChain client reads it from the environment automatically, and the chat service sends it as the `api-key` header when deleting. |

**Why Qdrant:** it is open source, runs in one Docker container, has a good LangChain integration, and supports filtering, sparse vectors and quantization when they are needed later.

**Why one collection per conversation:** it makes cleanup trivial (delete one collection) and keeps one user's chunks fully separate from another's.

### Limitations

| Limitation | Effect |
|---|---|
| **Many collections do not scale well** | Each Qdrant collection has its own index and overhead. Qdrant's own guidance for many users is a single collection with a filter field. Thousands of conversations means thousands of collections. |
| **Duplicates** | Uploading the same PDF twice in one conversation stores every chunk twice, so the top 5 results can contain the same text twice. |
| **One key for everything** | The same API key can read, write and delete every collection. A leaked key exposes every uploaded document. |
| **Cleanup can be missed** | The delete call is "fire and forget". If Qdrant is down at that moment, the collection stays forever. |

### What could be better

- **One shared collection, filtered by conversation.** Store `conversationId`, `userId`, `fileName`, `fileHash` and `page` with each chunk, add a payload index on `conversationId`, and filter every search by it. Deleting a conversation then becomes "delete points where `conversationId` = X". This is Qdrant's recommended multi-tenant design.
- **Skip duplicate files** by checking `fileHash` before ingestion.
- **Limit what each key can do.** Qdrant Cloud supports keys limited to certain collections or to read-only access. Keep self-hosted Qdrant on a private network.
- **Retry cleanup**, or run a nightly job that removes collections or points whose conversation no longer exists.
- At large scale, turn on **quantization**, which stores compressed vectors and cuts memory use with little loss in accuracy.

| Alternative | Trade-off |
|---|---|
| **pgvector** (PostgreSQL) | One database for everything, strong transactions; less tuned for large vector workloads |
| **MongoDB Atlas Vector Search** | The project already uses MongoDB; requires Atlas |
| **Pinecone** | Fully managed, nothing to run; paid, and data leaves your servers |
| **Chroma** | Very simple for prototypes; fewer production features |

---

## 5. Retrieval

Retrieval decides which chunks the model sees. If the right passage is not in those chunks, the model cannot use it.

### What is done

```js
const relevantDocs = await store.similaritySearch(prompt, 5);
```

| Setting | Value |
|---|---|
| Method | Dense vector search only |
| Number of chunks (k) | 5 |
| Query | The user's message, exactly as typed |
| Score threshold | None: the 5 closest chunks are always returned, even if none is relevant |
| Reranking | None |
| Diversity | None: the 5 chunks can be near-copies of each other, given the 25% overlap |
| Filters | None: in a conversation with several PDFs, all are searched together |

Five chunks of about 1,000 characters each add roughly 1,250 tokens to the prompt. That is cheap, and it leaves room for a detailed answer.

### Limitations

| Limitation | Example |
|---|---|
| **Follow-up questions lose their subject** | After *"What is the refund policy?"*, the question *"How long does it take?"* is searched on its own. The search does not know "it" means a refund. |
| **Exact terms can be missed** | Dense embeddings capture meaning but can miss exact codes, names and numbers, such as *"clause 14.3(b)"* or *"SKU-4471"*. |
| **Neighbouring chunks crowd out others** | Overlapping chunks are very similar, so two or three of the five slots can hold nearly the same text. |
| **Weak matches are still sent** | For a question the PDF does not cover, the 5 "closest" chunks are unrelated. The prompt tells the model to say the answer was not found, but nothing checks this. |
| **Broad questions** | *"Summarise this document"* needs the whole document. Five chunks cover only a small part of it. |

### Retrieval strategies compared

| Strategy | What it adds | Cost |
|---|---|---|
| **Dense search** *(used)* | Matches by meaning | One embedding per question |
| **Hybrid search** | Adds keyword search (BM25 or sparse vectors) and merges both result lists, for example with reciprocal rank fusion | Qdrant supports sparse vectors natively; the sparse vectors must also be built at ingestion |
| **Reranking** | Fetch about 20 candidates, then a cross-encoder model (for example Cohere Rerank or BGE reranker) scores each one against the question and keeps the best 5 | One extra model call; often the largest single quality gain |
| **MMR (maximal marginal relevance)** | Picks chunks that are relevant *and* different from each other | Almost free; LangChain has `maxMarginalRelevanceSearch` |
| **Query rewriting** | A model turns a follow-up into a standalone question using the chat history | One small model call |
| **Multi-query / HyDE** | Search with several rewordings of the question, or with an imagined answer | Extra model and embedding calls |
| **Score threshold** | Drops chunks below a similarity score | Free; the cut-off must be tuned |
| **Metadata filtering** | Limits search to one file, a page range or a section | Needs the metadata described above |
| **Summary route** | Detects "summarise" requests and uses a map-reduce summary instead of top-k | Many model calls for long PDFs |

### What could be better, in order

1. **Rewrite follow-up questions** using the conversation memory that already exists in Redis.
2. **Retrieve more, then rerank:** fetch 20, rerank, keep 5.
3. **Add hybrid search** so exact names and numbers are found.
4. **Use MMR or remove near-duplicates** before building the prompt.
5. **Add a score threshold.** When nothing is close enough, reply "not found in the PDF" without calling the answer model at all.

---

## 6. Generating the answer

### What is done

The five chunks are joined with blank lines and sent with the question:

```js
new SystemMessage(systemPrompt),
new HumanMessage(`Context: ${chunks} Question: ${state.prompt}`)
```

The instructions say: answer only from the PDF, never make up information, reply *"I could not find this information in the uploaded PDF"* when the answer is missing, and use Markdown.

| Setting | Value |
|---|---|
| Model | GPT-OSS 120B on Groq (`documentModel`), with the same model at temperature 0.4 as a backup |
| Temperature | 0 |
| Conversation history | Not sent |
| Citations | Not requested |

### Limitations

- **The backup uses the same provider.** Both the main and backup models run on Groq. If Groq is down, both fail. A backup on a different provider (for example Gemini at a low temperature) would keep PDF questions working.
- **No citations.** The user cannot check where an answer came from.
- **No history.** The model sees only the current question, so *"explain that in simpler words"* has nothing to refer to.
- **Context is not clearly separated.** The chunks sit in plain text next to the question. Clear delimiters make it easier for the model to tell document text from instructions. They also reduce the risk of a PDF containing text such as *"ignore previous instructions"*.
- **The "not found" reply is not checked.** Nothing confirms that the answer is actually supported by the chunks.

### What could be better

- Add a **backup model from another provider** for PDF RAG, also at a low temperature.
- **Number each chunk** with its file and page (`[1] report.pdf, p. 12`) and ask for citations like `[1]` in the answer. The website can then show the sources under the reply.
- Wrap the context in tags such as `<document>…</document>`, and tell the model that text inside them is data, not instructions.
- Send the **last few messages** of the conversation along with the rewritten question.
- Optionally add a **grounding check**: a second, cheap model call asks whether each sentence of the answer is supported by the chunks.
- Fix the small typo in the prompt (*"Makrdown"*).

---

## Routing and follow-up questions

| Situation | What happens |
|---|---|
| A PDF is attached and the agent is **Auto** | The router picks PDF RAG without calling a model |
| A PDF is attached and the user picked another agent | The chosen agent runs; the PDF is not indexed |
| A follow-up **without** a file, agent **Auto** | The router asks a model to choose, and it usually picks **Chat**, which cannot see the PDF |
| A follow-up without a file, **PDF RAG picked by hand** | The conversation's existing collection is searched, with no new upload |

**What could be better:** when a conversation already has PDF data, the router could prefer PDF RAG for questions that seem to be about the document. Alternatively, the website could show a "Ask about your PDF" chip after an upload.

---

## Failure handling and cost

| Case | Result |
|---|---|
| The PDF has no readable text, for example a scan | No chunks are created. Without an earlier collection, the search fails, the agent reports `failed`, and the user is **not charged**. |
| Qdrant or the embedding service is down | The agent catches the error, reports `failed`, and the user is not charged |
| The answer model fails | The Groq model falls back to Gemini automatically |
| The question is not covered by the PDF | The model is told to say so; this is not enforced |

**Cost per question:** 12 credits, the most expensive agent along with Vision. A question with a new upload costs one embedding call per 100 chunks, one embedding call for the question, one Qdrant search and one model call. A follow-up question skips extraction and chunk embedding.

**Speed:** extraction and embedding happen while the user waits. A large PDF can add several seconds to the first question. A background ingestion job with a "processing your PDF" status would keep the chat responsive.

---

## Evaluation

There is no automated evaluation yet. Without it, there is no way to tell whether a change to chunk size, k or the model makes answers better or worse.

A small, practical setup:

1. **Build a test set.** Pick 3 to 5 representative PDFs and write 30 to 50 questions with the correct answer and the page it comes from. Include questions the PDF *cannot* answer.
2. **Measure retrieval on its own:**
   - **Recall@5:** how often the correct passage is among the 5 chunks.
   - **MRR:** how high the correct passage is ranked, on average.
3. **Measure the answers:**
   - **Faithfulness:** is every claim supported by the chunks?
   - **Answer relevance:** does it answer the question?
   - **Correct refusals:** does it say "not found" for questions the PDF does not cover?
   Tools such as RAGAS or DeepEval measure these with an AI model as the judge.
4. **Log every question** with its retrieved chunks and scores, so bad answers can be traced to bad retrieval or bad generation.

Run the test set after every change to chunking, embeddings, retrieval or prompts.

---

## Improvement plan

Ordered by value for effort.

| # | Change | Effort | Impact |
|:---:|---|:---:|:---:|
| 1 | Store page number, file name and file hash with each chunk | Low | High: enables citations, filtering and de-duplication |
| 2 | Add a low-temperature backup model from another provider | Very low | Medium: PDF questions keep working when Groq is down |
| 3 | Set embedding task types (`RETRIEVAL_DOCUMENT` / `RETRIEVAL_QUERY`) | Very low | Medium |
| 4 | Rewrite follow-up questions using conversation memory | Low | High for multi-turn use |
| 5 | Ask for and display citations | Low | High: users can check answers |
| 6 | Build the evaluation set | Medium | High: makes every later change measurable |
| 7 | Retrieve 20, rerank to 5 | Medium | High |
| 8 | Hybrid (dense + keyword) search | Medium | Medium to high for names, codes and numbers |
| 9 | One shared Qdrant collection filtered by `conversationId`, with limited API keys | Medium | High for scale and security |
| 10 | Skip duplicate files by hash; reduce overlap; 768-dimension embeddings | Low | Medium: lower storage and cost |
| 11 | OCR for scanned PDFs | Medium | High for users with scans |
| 12 | Background ingestion with progress | Medium | Medium: faster first reply |

---

## Glossary

| Word | Simple meaning |
|---|---|
| **BM25** | A classic keyword-search scoring method, based on how often words appear |
| **Chunk** | A small piece of a document that is embedded and searched on its own |
| **Collection** | A named group of vectors in Qdrant, similar to a table |
| **Cosine similarity** | A measure of how closely two embeddings point in the same direction; higher means more similar meaning |
| **Cross-encoder** | A model that reads a question and a passage together and scores how well they match; slower but more accurate than comparing embeddings |
| **Dense vector** | An embedding where every number carries some meaning; good at matching meaning |
| **Embedding** | A list of numbers that represents the meaning of text |
| **Grounding** | Making sure an answer is based on given source text |
| **HyDE** | Searching with an imagined answer instead of the question |
| **Hybrid search** | Combining meaning-based and keyword-based search |
| **Ingestion** | Reading, chunking, embedding and storing a document |
| **k** | The number of chunks retrieved for each question |
| **MMR** | A way to choose results that are relevant but not repetitive |
| **OCR** | Turning a picture of text into real text |
| **Payload** | The extra data stored with each vector in Qdrant, such as the chunk text and page |
| **Quantization** | Storing vectors in a compressed form to save memory |
| **RAG** | Retrieval-augmented generation: find relevant text, then answer from it |
| **Reranking** | Re-ordering search results with a more accurate model |
| **Sparse vector** | A vector that is mostly zeros, with values only for words that appear; used for keyword search |
| **Temperature** | A model setting that controls how varied its answers are |
| **Token** | The unit models use to measure text; about 4 characters of English |
| **Vector database** | A database that finds stored embeddings closest to a given one |
