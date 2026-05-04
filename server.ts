import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import natural from "natural";
import { RandomForestClassifier } from "ml-random-forest";
import SVM from "ml-svm";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '50mb' }));

// --- NLP & ML Logic ---

import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

async function getGeminiEmbeddings(texts: string[]): Promise<number[][]> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.warn("GEMINI_API_KEY not set, skipping embeddings");
    return [];
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const model = 'gemini-embedding-2-preview';
    
    // Process in batches to avoid payload limits
    const batchSize = 10;
    const allEmbeddings: number[][] = [];
    
    for (let i = 0; i < texts.length; i += batchSize) {
      const batch = texts.slice(i, i + batchSize);
      const result = await ai.models.embedContent({
        model,
        contents: batch.map(text => ({ parts: [{ text }] }))
      });
      
      if (result.embeddings) {
        allEmbeddings.push(...result.embeddings.map(e => e.values || []));
      }
    }
    
    return allEmbeddings;
  } catch (e) {
    console.error("Gemini embedding error:", e);
    return [];
  }
}

const tokenizer = new natural.WordTokenizer();
const TfIdf = natural.TfIdf;

interface Config {
  task: string;
  extraction: "tfidf" | "embeddings";
  maxFeatures: number;
  ga: {
    popSize: number;
    generations: number;
    crossoverRate: number;
    mutationRate: number;
  };
  rl: {
    alpha: number;
    gamma: number;
    epsilon: number;
  };
  classifier: "rf" | "svm" | "nb";
}

interface Dataset {
  texts: string[];
  labels: number[];
  config: Config;
}

interface ProcessedData {
  features: string[];
  matrix: number[][];
  labels: number[];
  config: Config;
}

function preprocessText(text: string, removeStopwords = true): string[] {
  const tokens = tokenizer.tokenize(text.toLowerCase()) || [];
  if (!removeStopwords) return tokens;
  const stopwords = new Set(natural.stopwords);
  const cleanTokens = tokens.filter(t => !stopwords.has(t) && t.length > 2);
  
  // Generate n-grams (1,2)
  const bigrams = [];
  for (let i = 0; i < cleanTokens.length - 1; i++) {
    bigrams.push(`${cleanTokens[i]} ${cleanTokens[i+1]}`);
  }
  
  return [...cleanTokens, ...bigrams];
}

async function extractFeatures(texts: string[], config: Config): Promise<ProcessedData> {
  if (config.extraction === "embeddings") {
    const embeddings = await getGeminiEmbeddings(texts);
    if (embeddings.length > 0) {
      return {
        features: Array.from({ length: embeddings[0].length }, (_, i) => `dim_${i}`),
        matrix: embeddings,
        labels: [],
        config
      };
    }
  }

  // Fallback to TF-IDF
  const tfidf = new TfIdf();
  texts.forEach(text => {
    tfidf.addDocument(preprocessText(text));
  });

  const allTerms: Record<string, number> = {};
  texts.forEach((_, i) => {
    tfidf.listTerms(i).forEach(item => {
      allTerms[item.term] = (allTerms[item.term] || 0) + item.tfidf;
    });
  });

  const sortedTerms = Object.entries(allTerms)
    .sort((a, b) => b[1] - a[1])
    .slice(0, config.maxFeatures)
    .map(e => e[0]);

  const matrix = texts.map((_, i) => {
    const docTerms = tfidf.listTerms(i);
    const row = new Array(sortedTerms.length).fill(0);
    docTerms.forEach(item => {
      const idx = sortedTerms.indexOf(item.term);
      if (idx !== -1) row[idx] = item.tfidf;
    });
    return row;
  });

  return {
    features: sortedTerms,
    matrix,
    labels: [],
    config
  };
}

// --- GA & RL Logic ---

class QLearningAgent {
  qTable: Record<string, number[]> = {};
  alpha: number;
  gamma: number;
  epsilon: number;

  constructor(config: Config["rl"]) {
    this.alpha = config.alpha;
    this.gamma = config.gamma;
    this.epsilon = config.epsilon;
  }

  getQValues(state: string, numActions: number): number[] {
    if (!this.qTable[state]) {
      this.qTable[state] = new Array(numActions).fill(0);
    }
    return this.qTable[state];
  }

  chooseAction(state: string, numActions: number): number {
    if (Math.random() < this.epsilon) {
      return Math.floor(Math.random() * numActions);
    }
    const qValues = this.getQValues(state, numActions);
    return qValues.indexOf(Math.max(...qValues));
  }

  update(state: string, action: number, reward: number, nextState: string, numActions: number) {
    const qValues = this.getQValues(state, numActions);
    const nextQValues = this.getQValues(nextState, numActions);
    const maxNextQ = Math.max(...nextQValues);
    qValues[action] += this.alpha * (reward + this.gamma * maxNextQ - qValues[action]);
  }
}

class GeneticAlgorithm {
  population: number[][] = [];
  fitnesses: number[] = [];
  processedData: ProcessedData;
  rlAgent: QLearningAgent;
  generation = 0;
  config: Config;

  constructor(data: ProcessedData) {
    this.processedData = data;
    this.config = data.config;
    this.rlAgent = new QLearningAgent(this.config.rl);
  }

  initialize() {
    const numFeatures = this.processedData.features.length;
    this.population = Array.from({ length: this.config.ga.popSize }, () =>
      Array.from({ length: numFeatures }, () => (Math.random() > 0.9 ? 1 : 0))
    );
  }

  async evaluateFitness(chromosome: number[]) {
    const selectedIndices = chromosome.map((v, i) => v === 1 ? i : -1).filter(i => i !== -1);
    if (selectedIndices.length === 0) return { fitness: 0, accuracy: 0, precision: 0, recall: 0, f1: 0, reductionRatio: 0 };

    const X = this.processedData.matrix.map(row => selectedIndices.map(i => row[i]));
    const y = this.processedData.labels;

    const splitIdx = Math.floor(X.length * 0.8);
    const trainX = X.slice(0, splitIdx);
    const trainY = y.slice(0, splitIdx);
    const testX = X.slice(splitIdx);
    const testY = y.slice(splitIdx);

    try {
      let predictions: number[] = [];
      
      if (this.config.classifier === "rf") {
        const rf = new RandomForestClassifier({
          nEstimators: 20,
          replacement: true,
          useSampleBagging: true
        });
        rf.train(trainX, trainY);
        predictions = rf.predict(testX);
      } else if (this.config.classifier === "svm") {
        const svm = new SVM({
          C: 1.0,
          tol: 1e-3,
          maxPasses: 10,
          kernel: 'linear'
        });
        const mappedTrainY = trainY.map(y => y === 1 ? 1 : -1);
        svm.train(trainX, mappedTrainY);
        predictions = svm.predict(testX).map((p: any) => p === 1 ? 1 : 0);
      } else if (this.config.classifier === "nb") {
        const nb = new natural.BayesClassifier();
        trainX.forEach((row, i) => {
          nb.addDocument(row.map(String), String(trainY[i]));
        });
        nb.train();
        predictions = testX.map(row => Number(nb.classify(row.map(String))));
      }
      
      let tp = 0, fp = 0, fn = 0, tn = 0;
      predictions.forEach((p, i) => {
        if (p === 1 && testY[i] === 1) tp++;
        else if (p === 1 && testY[i] === 0) fp++;
        else if (p === 0 && testY[i] === 1) fn++;
        else if (p === 0 && testY[i] === 0) tn++;
      });

      const accuracy = (tp + tn) / testY.length;
      const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
      const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
      const f1 = precision + recall > 0 ? 2 * (precision * recall) / (precision + recall) : 0;
      
      const reductionRatio = 1 - (selectedIndices.length / chromosome.length);
      const fitness = (accuracy * 0.6) + (f1 * 0.2) + (reductionRatio * 0.2);
      
      return { fitness, accuracy, precision, recall, f1, reductionRatio };
    } catch (e) {
      console.error("Evaluation error:", e);
      return { fitness: 0, accuracy: 0, precision: 0, recall: 0, f1: 0, reductionRatio: 0 };
    }
  }

  async runGeneration() {
    const popSize = this.population.length;
    
    const stats = await Promise.all(this.population.map(c => this.evaluateFitness(c)));
    this.fitnesses = stats.map(s => s.fitness);
    
    const maxFitness = Math.max(...this.fitnesses);
    const bestIdx = this.fitnesses.indexOf(maxFitness);
    const bestStats = stats[bestIdx];
    const bestChromosome = this.population[bestIdx];

    const state = Math.floor(bestStats.fitness * 10).toString();
    const action = this.rlAgent.chooseAction(state, 3);
    const mutationRate = [0.01, 0.05, 0.1][action];

    const newPop: number[][] = [];
    for (let i = 0; i < popSize; i++) {
      const parent1 = this.tournamentSelect();
      const parent2 = this.tournamentSelect();
      let child = this.crossover(parent1, parent2);
      child = this.mutate(child, mutationRate);
      newPop.push(child);
    }

    newPop[0] = [...bestChromosome];

    const oldBestFitness = bestStats.fitness;
    this.population = newPop;
    this.generation++;

    const newBestStats = await this.evaluateFitness(newPop[0]);
    const reward = newBestStats.fitness - oldBestFitness;
    const nextState = Math.floor(newBestStats.fitness * 10).toString();
    this.rlAgent.update(state, action, reward, nextState, 3);

    return {
      generation: this.generation,
      fitness: newBestStats.fitness,
      accuracy: newBestStats.accuracy,
      precision: newBestStats.precision,
      recall: newBestStats.recall,
      f1: newBestStats.f1,
      reductionRatio: newBestStats.reductionRatio,
      featureCount: newPop[0].filter(v => v === 1).length,
      bestChromosome: newPop[0],
      qTable: this.rlAgent.qTable
    };
  }

  tournamentSelect() {
    const k = 3;
    let best = Math.floor(Math.random() * this.population.length);
    for (let i = 1; i < k; i++) {
      const next = Math.floor(Math.random() * this.population.length);
      if (this.fitnesses[next] > this.fitnesses[best]) {
        best = next;
      }
    }
    return this.population[best];
  }

  crossover(p1: number[], p2: number[]) {
    if (Math.random() > this.config.ga.crossoverRate) return [...p1];
    const point = Math.floor(Math.random() * p1.length);
    return [...p1.slice(0, point), ...p2.slice(point)];
  }

  mutate(c: number[], rate: number) {
    // Combine base mutation rate with RL-guided rate
    const effectiveRate = (rate + this.config.ga.mutationRate) / 2;
    return c.map(v => (Math.random() < effectiveRate ? (v === 1 ? 0 : 1) : v));
  }
}

// --- API Routes ---

let currentGA: GeneticAlgorithm | null = null;

app.post("/api/upload", async (req, res) => {
  const { texts, labels, config } = req.body as Dataset;
  if (!texts || !labels || texts.length !== labels.length) {
    return res.status(400).json({ error: "Invalid dataset" });
  }

  const processed = await extractFeatures(texts, config);
  processed.labels = labels;
  currentGA = new GeneticAlgorithm(processed);
  currentGA.initialize();

  res.json({
    message: "Dataset processed",
    featureCount: processed.features.length,
    sampleFeatures: processed.features.slice(0, 10)
  });
});

app.post("/api/step", async (req, res) => {
  if (!currentGA) return res.status(400).json({ error: "No dataset uploaded" });
  const result = await currentGA.runGeneration();
  res.json(result);
});

app.get("/api/features", (req, res) => {
  if (!currentGA) return res.status(400).json({ error: "No dataset uploaded" });
  res.json({ features: currentGA.processedData.features });
});

app.get("/api/compare", async (req, res) => {
  if (!currentGA) return res.status(400).json({ error: "No dataset uploaded" });
  
  const numFeatures = currentGA.processedData.features.length;
  const fullChromosome = new Array(numFeatures).fill(1);
  const fullStats = await currentGA.evaluateFitness(fullChromosome);
  
  res.json({
    full: fullStats,
    optimized: currentGA.fitnesses.length > 0 ? Math.max(...currentGA.fitnesses) : 0
  });
});

// --- Vite Setup ---

async function startServer() {
  const PORT = 3000;

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
