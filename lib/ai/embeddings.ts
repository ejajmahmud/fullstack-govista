import { pipeline, type FeatureExtractionPipeline } from "@xenova/transformers";

export const EMBEDDING_MODEL = "Xenova/multilingual-e5-small";

export class Embeddings {
  private static pipe: Promise<FeatureExtractionPipeline> | null = null;

  private static getPipe(): Promise<FeatureExtractionPipeline> {
    if (!this.pipe) {
      this.pipe = pipeline(
        "feature-extraction",
        EMBEDDING_MODEL
      ) as Promise<FeatureExtractionPipeline>;
    }
    return this.pipe;
  }

  static async embed(text: string): Promise<number[]> {
    const pipe = await this.getPipe();
    const output = await pipe(text, { pooling: "mean", normalize: true });
    return Array.from(output.data as Float32Array);
  }
}
