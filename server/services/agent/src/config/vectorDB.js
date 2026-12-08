import "dotenv/config";
import { QdrantVectorStore } from "@langchain/qdrant";
import embeddings from "./embeddings.js";

export default async function vectorStore(docs, collectionName) {
  const config = { url: process.env.QDRANT_URL, collectionName };

  // New PDFs are added to the conversation's collection; follow-ups reuse it as-is
  return docs.length
    ? await QdrantVectorStore.fromDocuments(docs, embeddings, config)
    : await QdrantVectorStore.fromExistingCollection(embeddings, config);
}
