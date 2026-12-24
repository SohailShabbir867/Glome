import mongoose from 'mongoose';

// Stores L2-normalized Gemini vector embeddings for Glome catalog products,
// categories, coupons, and store policies to power customer RAG search.
const knowledgeChunkSchema = new mongoose.Schema(
  {
    docKey: { type: String, required: true, unique: true, index: true },
    sourceType: {
      type: String,
      enum: ['product', 'category', 'policy', 'coupon', 'store'],
      required: true,
      index: true,
    },
    sourceId: { type: String, default: null },
    title: { type: String, required: true, trim: true },
    content: { type: String, required: true },
    contentHash: { type: String, required: true },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    embeddingModel: { type: String, required: true },
    embeddingDims: { type: Number, required: true },
    embedding: { type: [Number], required: true },
  },
  { timestamps: true },
);

knowledgeChunkSchema.index({ embeddingModel: 1, embeddingDims: 1 });

export const KnowledgeChunk = mongoose.model('KnowledgeChunk', knowledgeChunkSchema);
