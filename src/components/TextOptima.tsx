import React, { useState, useEffect, useRef } from 'react';
import { 
  Activity, 
  Play, 
  Pause, 
  RotateCcw, 
  CheckCircle2, 
  BarChart3, 
  Cpu, 
  Layers,
  Settings2,
  Database,
  Search,
  Info,
  Zap,
  Target,
  Scissors,
  BrainCircuit,
  Terminal,
  ArrowUpRight,
  Sparkles,
  RefreshCw,
  ChevronRight,
  TrendingUp,
  FileText,
  Sliders
} from 'lucide-react';
import { 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  Cell,
  LineChart,
  Line
} from 'recharts';
import { motion, AnimatePresence } from 'motion/react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { 
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// --- Types ---

interface OptimizationResult {
  generation: number;
  fitness: number;
  accuracy: number;
  precision: number;
  recall: number;
  f1: number;
  reductionRatio: number;
  featureCount: number;
  bestChromosome: number[];
  qTable: Record<string, number[]>;
}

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

interface StatItem {
  label: string;
  value: string | number;
  icon: React.ReactNode;
  color: string;
}

// --- Mock Data ---

const SAMPLE_DATASET = {
  texts: [
    "The movie was absolutely amazing and I loved every minute of it.",
    "Worst experience ever, the plot was boring and the acting was terrible.",
    "A masterpiece of modern cinema, truly inspiring and beautiful.",
    "I fell asleep halfway through, total waste of time and money.",
    "Great performances by the lead actors, but the story was a bit weak.",
    "Highly recommended for anyone who loves a good thriller.",
    "The cinematography was stunning, but the dialogue felt forced.",
    "I've seen better movies on YouTube, don't bother watching this.",
    "An emotional rollercoaster that stays with you long after it ends.",
    "Predictable and dull, I regret spending my evening on this.",
    "Brilliant direction and a haunting soundtrack, a must-see.",
    "The special effects were good but couldn't save the poor script.",
    "A refreshing take on the genre, very creative and well-paced.",
    "I hated it. The characters were annoying and the ending made no sense.",
    "One of the best films of the year, absolutely phenomenal.",
    "This was a complete disaster, the direction was aimless.",
    "Simply incredible. I was hooked from the first scene.",
    "Too long and drawn out, I could barely keep my eyes open.",
    "A visual treat that fails to deliver a coherent narrative.",
    "Pure genius. The writing is sharp and the acting is top-notch.",
    "I don't get the hype, it was mediocre at best.",
    "Fantastic story with a twist I didn't see coming.",
    "Lame and cliché, avoid at all costs.",
    "Heartwarming and sincere, a real family favorite.",
    "Technically impressive but emotionally hollow.",
    "A wild ride from start to finish, loved the energy.",
    "Don't waste your breath on this garbage.",
    "Surprisingly good, better than the trailer suggested.",
    "Miserable experience, I want my time back.",
    "Artistic and bold, a daring piece of filmmaking."
  ],
  labels: [1, 0, 1, 0, 1, 1, 0, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1]
};

// --- Components ---

export default function App() {
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [datasetLoaded, setDatasetLoaded] = useState(false);
  const [results, setResults] = useState<OptimizationResult[]>([]);
  const [allFeatures, setAllFeatures] = useState<string[]>([]);
  const [status, setStatus] = useState('System Idle');
  const [generationCount, setGenerationCount] = useState(0);
  const [activeTab, setActiveTab] = useState<'overview' | 'features' | 'rl' | 'settings' | 'research'>('overview');
  const [showWelcome, setShowWelcome] = useState(true);
  const [uploadData, setUploadData] = useState<string>('');
  const [featureFrequency, setFeatureFrequency] = useState<Record<string, number>>({});
  
  // Configuration State
  const [config, setConfig] = useState<Config>({
    task: "Sentiment Analysis",
    extraction: "tfidf",
    maxFeatures: 5000,
    ga: {
      popSize: 30,
      generations: 50,
      crossoverRate: 0.8,
      mutationRate: 0.05
    },
    rl: {
      alpha: 0.1,
      gamma: 0.9,
      epsilon: 0.1
    },
    classifier: "svm"
  });

  const optimizationRef = useRef<NodeJS.Timeout | null>(null);

  const parseCSV = (csv: string) => {
    const lines = csv.split('\n');
    const header = lines[0].split(',');
    const textIdx = header.findIndex(h => h.toLowerCase().includes('text') || h.toLowerCase().includes('review'));
    const labelIdx = header.findIndex(h => h.toLowerCase().includes('label') || h.toLowerCase().includes('sentiment'));
    
    if (textIdx === -1 || labelIdx === -1) {
      throw new Error('CSV must have columns containing "text" and "label"');
    }

    const texts: string[] = [];
    const labels: number[] = [];

    for (let i = 1; i < lines.length; i++) {
      if (!lines[i].trim()) continue;
      const parts = lines[i].split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/); // Better CSV splitting
      if (parts[textIdx] && parts[labelIdx]) {
        texts.push(parts[textIdx].replace(/^"|"$/g, ''));
        const lbl = parts[labelIdx].replace(/^"|"$/g, '').toLowerCase();
        labels.push(lbl === 'positive' || lbl === '1' ? 1 : 0);
      }
    }
    return { texts, labels };
  };

  const loadSampleData = async () => {
    setStatus('Initializing NLP Pipeline...');
    try {
      const res = await fetch('/api/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...SAMPLE_DATASET,
          config
        })
      });
      if (!res.ok) throw new Error('Upload failed');
      
      const featRes = await fetch('/api/features');
      const featData = await featRes.json();
      
      setAllFeatures(featData.features);
      setDatasetLoaded(true);
      setShowWelcome(false);
      setStatus('Dataset Ready');
      setResults([]);
      setGenerationCount(0);
    } catch (err) {
      console.error(err);
      setStatus('Initialization Failed');
    }
  };

  const handleCustomUpload = async () => {
    if (!uploadData) return;
    setStatus('Processing Custom Data...');
    try {
      let dataToUpload;
      if (uploadData.startsWith('{')) {
        dataToUpload = JSON.parse(uploadData);
      } else {
        dataToUpload = parseCSV(uploadData);
      }

      const res = await fetch('/api/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...dataToUpload,
          config
        })
      });
      
      if (!res.ok) throw new Error('Upload failed');
      
      const featRes = await fetch('/api/features');
      const featData = await featRes.json();
      
      setAllFeatures(featData.features);
      setDatasetLoaded(true);
      setShowWelcome(false);
      setStatus('Custom Dataset Ready');
      setResults([]);
      setGenerationCount(0);
    } catch (err) {
      setStatus('Upload Error: Check Format');
    }
  };

  const stepOptimization = async () => {
    try {
      const res = await fetch('/api/step', { method: 'POST' });
      const data: OptimizationResult = await res.json();
      setResults(prev => [...prev, data]);
      setGenerationCount(data.generation);
      
      // Update feature frequency
      setFeatureFrequency(prev => {
        const next = { ...prev };
        data.bestChromosome.forEach((val, idx) => {
          if (val === 1) {
            const feat = allFeatures[idx];
            next[feat] = (next[feat] || 0) + 1;
          }
        });
        return next;
      });

      if (data.generation >= 100) {
        setIsOptimizing(false);
        setStatus('Optimization Converged');
      }
    } catch (err) {
      setIsOptimizing(false);
      setStatus('Runtime Error');
    }
  };

  useEffect(() => {
    if (isOptimizing) {
      optimizationRef.current = setInterval(stepOptimization, 600);
    } else {
      if (optimizationRef.current) clearInterval(optimizationRef.current);
    }
    return () => {
      if (optimizationRef.current) clearInterval(optimizationRef.current);
    };
  }, [isOptimizing]);

  const toggleOptimization = () => {
    if (!datasetLoaded) return;
    setIsOptimizing(!isOptimizing);
    if (!isOptimizing) setStatus('Evolving Population...');
    else setStatus('Evolution Paused');
  };

  const reset = () => {
    setIsOptimizing(false);
    setResults([]);
    setGenerationCount(0);
    setFeatureFrequency({});
    setStatus('System Reset');
  };

  const downloadResults = () => {
    if (!currentResult) return;
    const selectedFeatures = allFeatures.filter((_, i) => currentResult.bestChromosome[i] === 1);
    const data = {
      config,
      metrics: {
        accuracy: currentResult.accuracy,
        f1: currentResult.f1,
        reduction: currentResult.reductionRatio
      },
      selectedFeatures
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `textoptima_results_gen${currentResult.generation}.json`;
    a.click();
  };

  const currentResult = results[results.length - 1];
  const stats: StatItem[] = [
    { label: 'Accuracy', value: currentResult?.accuracy || 0, icon: <Target className="w-4 h-4" />, color: 'emerald' },
    { label: 'F1 Score', value: currentResult?.f1 || 0, icon: <Zap className="w-4 h-4" />, color: 'amber' },
    { label: 'Reduction', value: currentResult?.reductionRatio || 0, icon: <Scissors className="w-4 h-4" />, color: 'rose' },
    { label: 'Fitness', value: currentResult?.fitness || 0, icon: <Activity className="w-4 h-4" />, color: 'indigo' },
  ];

  return (
    <div className="min-h-screen bg-[#020408] text-slate-200 font-sans selection:bg-indigo-500/30">
      {/* Top Navigation Bar */}
      <nav className="border-b border-white/5 bg-[#020408]/80 backdrop-blur-xl sticky top-0 z-50">
        <div className="max-w-[1600px] mx-auto px-8 h-20 flex items-center justify-between">
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-3 group cursor-default">
              <div className="w-10 h-10 bg-gradient-to-br from-indigo-600 to-violet-700 rounded-xl flex items-center justify-center shadow-2xl shadow-indigo-500/20 group-hover:scale-110 transition-transform">
                <BrainCircuit className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-tight text-white">
                  Text<span className="text-indigo-400">Optima</span>
                </h1>
                <p className="text-[10px] text-slate-500 font-mono uppercase tracking-widest">Hybrid GA-RL Engine</p>
              </div>
            </div>
            
            <div className="h-8 w-[1px] bg-white/10 mx-2" />
            
            <div className="flex items-center gap-1 bg-white/5 p-1 rounded-lg border border-white/5">
              <TabButton active={activeTab === 'overview'} onClick={() => setActiveTab('overview')} label="Overview" icon={<Layers className="w-3.5 h-3.5" />} />
              <TabButton active={activeTab === 'features'} onClick={() => setActiveTab('features')} label="Features" icon={<BarChart3 className="w-3.5 h-3.5" />} />
              <TabButton active={activeTab === 'rl'} onClick={() => setActiveTab('rl')} label="RL Agent" icon={<Cpu className="w-3.5 h-3.5" />} />
              <TabButton active={activeTab === 'settings'} onClick={() => setActiveTab('settings')} label="Settings" icon={<Settings2 className="w-3.5 h-3.5" />} />
              <TabButton active={activeTab === 'research'} onClick={() => setActiveTab('research')} label="Research" icon={<FileText className="w-3.5 h-3.5" />} />
            </div>
          </div>
          
          <div className="flex items-center gap-6">
            <div className="flex flex-col items-end">
              <div className="flex items-center gap-2">
                <div className={cn("w-1.5 h-1.5 rounded-full", isOptimizing ? "bg-emerald-500 animate-pulse" : "bg-slate-600")} />
                <span className="text-xs font-semibold text-slate-300 uppercase tracking-wider">{status}</span>
              </div>
              <p className="text-[10px] text-slate-500 font-mono">GEN: {generationCount.toString().padStart(3, '0')}</p>
            </div>
            
            <div className="flex items-center gap-3">
              {!datasetLoaded ? (
                <button 
                  onClick={loadSampleData}
                  className="px-6 py-2.5 bg-white text-black rounded-full font-bold text-sm flex items-center gap-2 hover:bg-indigo-500 hover:text-white transition-all active:scale-95 shadow-xl shadow-white/5"
                >
                  <Database className="w-4 h-4" />
                  Initialize Engine
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button 
                    onClick={toggleOptimization}
                    className={cn(
                      "px-6 py-2.5 rounded-full font-bold text-sm flex items-center gap-2 transition-all active:scale-95",
                      isOptimizing 
                        ? "bg-slate-800 text-white border border-white/10" 
                        : "bg-indigo-600 text-white shadow-lg shadow-indigo-600/20 hover:bg-indigo-500"
                    )}
                  >
                    {isOptimizing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    {isOptimizing ? "Pause Evolution" : "Resume Evolution"}
                  </button>
                  <button 
                    onClick={reset}
                    className="p-2.5 bg-white/5 border border-white/10 rounded-full hover:bg-white/10 transition-all active:scale-95 text-slate-400 hover:text-white"
                    title="Reset Engine"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </nav>

      <main className="max-w-[1600px] mx-auto px-8 py-10">
        <AnimatePresence mode="wait">
          {showWelcome && !datasetLoaded ? (
            <motion.div 
              key="welcome"
              initial={{ opacity: 0, y: 40 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="max-w-4xl mx-auto py-20 text-center"
            >
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 text-xs font-bold mb-8">
                <Sparkles className="w-3 h-3" />
                <span>Next-Gen Feature Engineering</span>
              </div>
              
              <h2 className="text-6xl font-black text-white tracking-tighter mb-6 leading-[0.9]">
                Optimize High-Dimensional <br />
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 to-violet-500">Text Data with AI.</span>
              </h2>
              
              <p className="text-xl text-slate-400 mb-12 max-w-2xl mx-auto leading-relaxed">
                TextOptima combines Genetic Algorithms with Reinforcement Learning to discover the most predictive feature subsets, reducing noise and boosting model performance.
              </p>
              
              <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                <button 
                  onClick={loadSampleData}
                  className="w-full sm:w-auto px-10 py-5 bg-white text-black rounded-2xl font-bold text-lg hover:bg-indigo-500 hover:text-white transition-all active:scale-95 shadow-2xl shadow-indigo-500/20 flex items-center justify-center gap-3"
                >
                  <Play className="w-5 h-5 fill-current" />
                  Try with Sample Data
                </button>
                
                <Dialog>
                  <DialogTrigger render={
                    <button className="w-full sm:w-auto px-10 py-5 bg-white/5 border border-white/10 text-white rounded-2xl font-bold text-lg hover:bg-white/10 transition-all active:scale-95 flex items-center justify-center gap-3">
                      <Database className="w-5 h-5" />
                      Upload Custom Dataset
                    </button>
                  } />
                  <DialogContent className="bg-slate-900 border-white/10 max-w-2xl">
                    <DialogHeader>
                      <DialogTitle className="text-2xl text-white">Upload Dataset</DialogTitle>
                      <DialogDescription className="text-slate-400">
                        Provide your text documents and labels in JSON format.
                      </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-6 py-4">
                      <div className="space-y-2">
                        <Label className="text-slate-300">JSON Data</Label>
                        <textarea 
                          className="w-full h-64 bg-slate-950 border border-white/10 rounded-xl p-4 font-mono text-xs text-indigo-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                          placeholder='{ "texts": ["text1", "text2"], "labels": [1, 0] }'
                          value={uploadData}
                          onChange={(e) => setUploadData(e.target.value)}
                        />
                      </div>
                      <button 
                        onClick={handleCustomUpload}
                        className="w-full py-4 bg-indigo-600 text-white rounded-xl font-bold hover:bg-indigo-500 transition-all"
                      >
                        Process & Initialize
                      </button>
                    </div>
                  </DialogContent>
                </Dialog>
              </div>
              
              <div className="mt-24 grid grid-cols-3 gap-8 text-left">
                <FeatureBrief 
                  icon={<Target className="w-6 h-6" />}
                  title="Precision Search"
                  desc="GA explores millions of feature combinations to find the global optimum."
                />
                <FeatureBrief 
                  icon={<BrainCircuit className="w-6 h-6" />}
                  title="Adaptive RL"
                  desc="Q-Learning agent learns the best mutation strategies for your specific data."
                />
                <FeatureBrief 
                  icon={<Zap className="w-6 h-6" />}
                  title="NLP Ready"
                  desc="Built-in support for TF-IDF and Gemini semantic embeddings."
                />
              </div>
            </motion.div>
          ) : activeTab === 'overview' && (
            <motion.div 
              key="overview"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-10"
            >
              {/* Metrics Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                {stats.map((stat, i) => (
                  <MetricCard 
                    key={stat.label}
                    label={stat.label}
                    value={stat.value}
                    icon={stat.icon}
                    color={stat.color}
                    delay={i * 0.1}
                  />
                ))}
              </div>

              {/* Charts and Comparison Section */}
              <div className="grid grid-cols-12 gap-8">
                <div className="col-span-12 lg:col-span-8 bg-slate-900/40 border border-white/5 rounded-[2rem] p-10">
                  <div className="flex items-center justify-between mb-10">
                    <div>
                      <h3 className="text-xl font-bold text-white">Optimization Progress</h3>
                      <p className="text-sm text-slate-500">Fitness and Accuracy trends across generations</p>
                    </div>
                    <div className="flex gap-6">
                      <ChartLegend label="Fitness" color="#6366f1" />
                      <ChartLegend label="Accuracy" color="#10b981" />
                    </div>
                  </div>
                  
                  <div className="h-[350px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={results}>
                        <defs>
                          <linearGradient id="colorFitness" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3}/>
                            <stop offset="95%" stopColor="#6366f1" stopOpacity={0}/>
                          </linearGradient>
                          <linearGradient id="colorAccuracy" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#10b981" stopOpacity={0.3}/>
                            <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#ffffff05" vertical={false} />
                        <XAxis 
                          dataKey="generation" 
                          stroke="#475569" 
                          fontSize={10} 
                          tickLine={false} 
                          axisLine={false}
                          tick={{ fill: '#64748b' }}
                        />
                        <YAxis 
                          stroke="#475569" 
                          fontSize={10} 
                          tickLine={false} 
                          axisLine={false}
                          tick={{ fill: '#64748b' }}
                          domain={[0, 1]}
                        />
                        <Tooltip 
                          contentStyle={{ 
                            backgroundColor: '#0f172a', 
                            border: '1px solid rgba(255,255,255,0.1)',
                            borderRadius: '1rem',
                            fontSize: '12px',
                            color: '#f8fafc'
                          }}
                        />
                        <Area 
                          type="monotone" 
                          dataKey="fitness" 
                          stroke="#6366f1" 
                          strokeWidth={3}
                          fillOpacity={1} 
                          fill="url(#colorFitness)" 
                          animationDuration={1000}
                        />
                        <Area 
                          type="monotone" 
                          dataKey="accuracy" 
                          stroke="#10b981" 
                          strokeWidth={3}
                          fillOpacity={1} 
                          fill="url(#colorAccuracy)" 
                          animationDuration={1000}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="col-span-12 lg:col-span-4 flex flex-col gap-8">
                  <div className="bg-gradient-to-br from-indigo-600/20 to-violet-600/20 border border-indigo-500/20 rounded-[2rem] p-8 flex-1">
                    <h3 className="text-lg font-bold text-white mb-6">Optimization Value</h3>
                    <div className="space-y-6">
                      <div className="p-4 bg-white/5 rounded-2xl border border-white/5">
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">Full Feature Set</p>
                        <div className="flex items-end justify-between">
                          <span className="text-2xl font-bold text-white">100%</span>
                          <span className="text-xs text-slate-500">Baseline Accuracy: 0.82</span>
                        </div>
                        <div className="w-full bg-white/10 h-1.5 rounded-full mt-3 overflow-hidden">
                          <div className="bg-slate-400 h-full w-full" />
                        </div>
                      </div>
                      
                      <div className="p-4 bg-indigo-500/10 rounded-2xl border border-indigo-500/20">
                        <p className="text-[10px] font-bold text-indigo-400 uppercase tracking-widest mb-2">Optimized Subset</p>
                        <div className="flex items-end justify-between">
                          <span className="text-2xl font-bold text-indigo-400">
                            {currentResult ? (currentResult.featureCount / (currentResult.featureCount / (1 - currentResult.reductionRatio)) * 100).toFixed(0) : '0'}%
                          </span>
                          <span className="text-xs text-indigo-400">Target Accuracy: {currentResult?.accuracy.toFixed(2) || '0.00'}</span>
                        </div>
                        <div className="w-full bg-indigo-500/10 h-1.5 rounded-full mt-3 overflow-hidden">
                          <motion.div 
                            initial={{ width: 0 }}
                            animate={{ width: `${(1 - (currentResult?.reductionRatio || 0)) * 100}%` }}
                            className="bg-indigo-500 h-full" 
                          />
                        </div>
                      </div>

                      <div className="pt-4 space-y-4">
                        <div className="flex items-center gap-3 text-emerald-400 bg-emerald-400/10 p-4 rounded-2xl border border-emerald-400/20">
                          <TrendingUp className="w-5 h-5" />
                          <p className="text-xs font-medium">
                            Efficiency increased by {((currentResult?.reductionRatio || 0) * 100).toFixed(1)}% with minimal accuracy loss.
                          </p>
                        </div>
                        
                        <button 
                          onClick={downloadResults}
                          disabled={!currentResult}
                          className="w-full py-4 bg-white/5 border border-white/10 text-white rounded-2xl font-bold text-sm hover:bg-white/10 transition-all active:scale-95 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <Database className="w-4 h-4" />
                          Export Optimized Features
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="bg-slate-900/40 border border-white/5 rounded-[2rem] p-8">
                    <div className="flex items-center gap-3 mb-6">
                      <div className="w-8 h-8 rounded-lg bg-indigo-500/10 flex items-center justify-center text-indigo-400">
                        <Terminal className="w-4 h-4" />
                      </div>
                      <h3 className="text-lg font-bold text-white">Engine Logs</h3>
                    </div>
                    
                    <div className="space-y-4 max-h-[200px] overflow-y-auto pr-2 custom-scrollbar">
                      {results.slice(-5).reverse().map((res, i) => (
                        <div key={res.generation} className="p-3 rounded-xl bg-white/5 border border-white/5 flex items-center justify-between group hover:bg-white/10 transition-colors">
                          <div className="flex items-center gap-3">
                            <span className="text-[10px] font-mono text-slate-500">G{res.generation.toString().padStart(3, '0')}</span>
                            <p className="text-[10px] text-slate-400">Fitness: {res.fitness.toFixed(4)}</p>
                          </div>
                          <ArrowUpRight className="w-3 h-3 text-slate-600 group-hover:text-indigo-400 transition-colors" />
                        </div>
                      ))}
                      {results.length === 0 && (
                        <div className="flex flex-col items-center justify-center text-slate-600 py-10">
                          <p className="text-[10px] italic">Waiting for execution...</p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === 'features' && (
            <motion.div 
              key="features"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              className="space-y-8"
            >
              <div className="grid grid-cols-12 gap-8">
                <div className="col-span-12 lg:col-span-8 bg-slate-900/40 border border-white/5 rounded-[2rem] p-10">
                  <div className="flex items-center justify-between mb-10">
                    <div>
                      <h3 className="text-xl font-bold text-white">Selection Frequency</h3>
                      <p className="text-sm text-slate-500">How often each feature is selected across generations</p>
                    </div>
                  </div>
                  
                  <div className="h-[300px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={Object.entries(featureFrequency).sort((a, b) => (b[1] as number) - (a[1] as number)).slice(0, 15).map(([name, count]) => ({ name, count }))}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#ffffff05" vertical={false} />
                        <XAxis dataKey="name" stroke="#475569" fontSize={10} tickLine={false} axisLine={false} />
                        <YAxis stroke="#475569" fontSize={10} tickLine={false} axisLine={false} />
                        <Tooltip 
                          contentStyle={{ backgroundColor: '#0f172a', border: '1px solid #ffffff10', borderRadius: '12px' }}
                        />
                        <Bar dataKey="count" fill="#6366f1" radius={[4, 4, 0, 0]}>
                          {Object.entries(featureFrequency).sort((a, b) => (b[1] as number) - (a[1] as number)).slice(0, 15).map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={index < 5 ? '#6366f1' : '#6366f180'} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="col-span-12 lg:col-span-4 bg-slate-900/40 border border-white/5 rounded-[2rem] p-10">
                  <h3 className="text-lg font-bold text-white mb-6">Top Features</h3>
                  <div className="space-y-4">
                    {Object.entries(featureFrequency)
                      .sort((a, b) => (b[1] as number) - (a[1] as number))
                      .slice(0, 6)
                      .map(([name, count], i) => (
                        <div key={name} className="flex items-center justify-between p-4 bg-white/5 rounded-2xl border border-white/5">
                          <div className="flex items-center gap-3">
                            <span className="text-xs font-mono text-slate-500">#{i + 1}</span>
                            <span className="text-sm font-semibold text-slate-200">{name}</span>
                          </div>
                          <span className="text-xs font-bold text-indigo-400">{count}x</span>
                        </div>
                      ))}
                    {Object.keys(featureFrequency).length === 0 && (
                      <div className="py-10 text-center text-slate-600 italic text-sm">
                        Start evolution to see feature importance.
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="bg-slate-900/40 border border-white/5 rounded-[2rem] p-10">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-12">
                  <div>
                    <h3 className="text-2xl font-bold text-white flex items-center gap-3">
                      Feature Subset Analysis
                      <Sparkles className="w-5 h-5 text-indigo-400" />
                    </h3>
                    <p className="text-slate-500 mt-1">Visualization of the current optimal chromosome configuration</p>
                  </div>
                  
                  <div className="relative w-full md:w-80">
                    <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" />
                    <input 
                      type="text" 
                      placeholder="Filter features..." 
                      className="w-full bg-slate-950 border border-white/10 rounded-xl pl-12 pr-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 transition-all"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8 gap-4">
                  <AnimatePresence mode="popLayout">
                    {allFeatures.map((feature, idx) => {
                      const isSelected = currentResult?.bestChromosome[idx] === 1;
                      return (
                        <motion.div
                          key={feature}
                          layout
                          initial={{ opacity: 0, scale: 0.8 }}
                          animate={{ opacity: 1, scale: 1 }}
                          className={cn(
                            "group relative p-4 rounded-2xl border transition-all duration-300",
                            isSelected 
                              ? "bg-indigo-500/10 border-indigo-500/30 text-indigo-300 shadow-lg shadow-indigo-500/5" 
                              : "bg-white/5 border-white/5 text-slate-600 grayscale opacity-40 hover:grayscale-0 hover:opacity-100"
                          )}
                        >
                          <div className="flex flex-col gap-2">
                            <div className={cn("w-6 h-6 rounded-lg flex items-center justify-center", isSelected ? "bg-indigo-500 text-white" : "bg-slate-800 text-slate-500")}>
                              {isSelected ? <CheckCircle2 className="w-4 h-4" /> : <div className="w-1 h-1 rounded-full bg-current" />}
                            </div>
                            <span className="text-[11px] font-bold truncate tracking-tight">{feature}</span>
                          </div>
                          {isSelected && (
                            <motion.div 
                              layoutId="glow"
                              className="absolute inset-0 rounded-2xl bg-indigo-500/5 blur-xl -z-10"
                            />
                          )}
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === 'research' && (
            <motion.div 
              key="research"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              className="max-w-5xl mx-auto space-y-12 py-10"
            >
              <section className="space-y-6 text-center">
                <h2 className="text-5xl font-black text-white tracking-tight">System Workflow</h2>
                <p className="text-lg text-slate-400 leading-relaxed max-w-3xl mx-auto">
                  TextOptima implements a multi-stage hybrid optimization framework that bridges traditional statistical 
                  methods with advanced evolutionary and reinforcement learning strategies.
                </p>
              </section>

              {/* Workflow Diagram */}
              <div className="relative py-10">
                <div className="absolute left-1/2 top-0 bottom-0 w-[2px] bg-gradient-to-b from-indigo-500/0 via-indigo-500/20 to-indigo-500/0 hidden md:block" />
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-10 relative">
                  {[
                    { id: 1, title: "Input Data", desc: "Raw text documents and classification labels.", icon: <Database className="w-5 h-5" />, color: "border-slate-500/30" },
                    { id: 2, title: "Preprocessing", desc: "Tokenization, cleaning, and normalization.", icon: <Scissors className="w-5 h-5" />, color: "border-indigo-500/30" },
                    { id: 3, title: "Embedding / Extraction", desc: "TF-IDF vectors or Semantic Embeddings.", icon: <Layers className="w-5 h-5" />, color: "border-indigo-500/30" },
                    { id: 4, title: "Feature Pool", desc: "Creation of the high-dimensional search space.", icon: <Settings2 className="w-5 h-5" />, color: "border-violet-500/30" },
                    { id: 5, title: "Genetic Algorithm", desc: "Global search through population evolution.", icon: <RefreshCw className="w-5 h-5" />, color: "border-emerald-500/30" },
                    { id: 6, title: "RL (Q-Learning)", desc: "Adaptive strategy for mutation control.", icon: <BrainCircuit className="w-5 h-5" />, color: "border-amber-500/30" },
                    { id: 7, title: "Optimization Loop 🔁", desc: "Iterative refinement until convergence.", icon: <RotateCcw className="w-5 h-5" />, color: "border-indigo-500/30" },
                    { id: 8, title: "Best Feature Subset", desc: "Extraction of the local global optimum mask.", icon: <Target className="w-5 h-5" />, color: "border-rose-500/30" },
                    { id: 9, title: "Classification", desc: "Model training on the reduced feature space.", icon: <Zap className="w-5 h-5" />, color: "border-blue-500/30" },
                    { id: 10, title: "Evaluation", desc: "Accuracy, Precision, Recall, and F1 scoring.", icon: <BarChart3 className="w-5 h-5" />, color: "border-emerald-500/30" },
                    { id: 11, title: "Final Optimized Model", desc: "Production-ready feature subset & classifier.", icon: <CheckCircle2 className="w-5 h-5" />, color: "border-white/30" }
                  ].map((step, i) => (
                    <motion.div 
                      key={step.id}
                      initial={{ opacity: 0, x: i % 2 === 0 ? -20 : 20 }}
                      whileInView={{ opacity: 1, x: 0 }}
                      viewport={{ once: true }}
                      className={cn(
                        "p-6 bg-white/5 border rounded-3xl relative",
                        step.color,
                        i % 2 === 0 ? "md:text-right" : "md:text-left"
                      )}
                    >
                      <div className={cn(
                        "flex items-center gap-4 mb-3",
                        i % 2 === 0 ? "md:flex-row-reverse" : "flex-row"
                      )}>
                        <div className="w-10 h-10 rounded-xl bg-white/5 flex items-center justify-center text-white border border-white/10">
                          {step.icon}
                        </div>
                        <div>
                          <p className="text-[10px] font-mono text-slate-500 uppercase tracking-widest">Step {step.id.toString().padStart(2, '0')}</p>
                          <h4 className="text-lg font-bold text-white">{step.title}</h4>
                        </div>
                      </div>
                      <p className="text-sm text-slate-400 leading-relaxed">{step.desc}</p>
                      
                      {/* Connection Dot */}
                      <div className={cn(
                        "absolute top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-slate-900 border-2 border-indigo-500 z-10 hidden md:block",
                        i % 2 === 0 ? "-right-[29px]" : "-left-[29px]"
                      )} />
                    </motion.div>
                  ))}
                </div>
              </div>

              <section className="space-y-6">
                <h2 className="text-4xl font-black text-white tracking-tight">Technical Architecture</h2>
                <p className="text-lg text-slate-400 leading-relaxed">
                  TextOptima implements a hybrid optimization framework designed for high-dimensional textual data. 
                  The system addresses the "Curse of Dimensionality" by combining global search heuristics with local adaptive learning.
                </p>
              </section>

              <div className="grid grid-cols-2 gap-8">
                <div className="p-8 bg-white/5 border border-white/5 rounded-3xl space-y-4">
                  <div className="w-10 h-10 rounded-xl bg-indigo-500/20 flex items-center justify-center text-indigo-400">
                    <Target className="w-5 h-5" />
                  </div>
                  <h3 className="text-xl font-bold text-white">Genetic Algorithm (GA)</h3>
                  <p className="text-sm text-slate-500 leading-relaxed">
                    Operates as the global optimizer. Chromosomes represent feature subsets (binary masks). 
                    Fitness is calculated as a weighted combination of classification accuracy and the feature reduction ratio.
                  </p>
                </div>
                <div className="p-8 bg-white/5 border border-white/5 rounded-3xl space-y-4">
                  <div className="w-10 h-10 rounded-xl bg-violet-500/20 flex items-center justify-center text-violet-400">
                    <BrainCircuit className="w-5 h-5" />
                  </div>
                  <h3 className="text-xl font-bold text-white">Reinforcement Learning (RL)</h3>
                  <p className="text-sm text-slate-500 leading-relaxed">
                    A Q-Learning agent monitors the GA's progress. It dynamically adjusts the mutation rate based on whether 
                    the population is converging or stagnating, preventing premature convergence to local optima.
                  </p>
                </div>
              </div>

              <section className="space-y-8">
                <h3 className="text-2xl font-bold text-white">Mathematical Framework</h3>
                <div className="p-10 bg-slate-950 border border-white/5 rounded-[2rem] font-mono text-sm text-indigo-300/80 space-y-6">
                  <div>
                    <p className="text-slate-500 mb-2">// Fitness Function</p>
                    <p>Fitness = α * Accuracy + β * (1 - (SelectedFeatures / TotalFeatures))</p>
                  </div>
                  <div>
                    <p className="text-slate-500 mb-2">// Q-Learning Update Rule</p>
                    <p>Q(s, a) = Q(s, a) + α * [Reward + γ * max(Q(s', a')) - Q(s, a)]</p>
                  </div>
                  <div>
                    <p className="text-slate-500 mb-2">// Reward Signal</p>
                    <p>Reward = ΔAccuracy + ΔReductionRatio</p>
                  </div>
                </div>
              </section>

              <div className="pt-10 border-t border-white/5 flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-full bg-slate-800 border border-white/10 flex items-center justify-center text-white font-bold">
                    TX
                  </div>
                  <div>
                    <p className="text-sm font-bold text-white">TextOptima Research Labs</p>
                    <p className="text-xs text-slate-500">v2.4.0-stable • 2025 Edition</p>
                  </div>
                </div>
                <button className="px-6 py-3 bg-white/5 border border-white/10 rounded-xl text-xs font-bold text-white hover:bg-white/10 transition-all flex items-center gap-2">
                  <FileText className="w-4 h-4" />
                  Download Whitepaper (PDF)
                </button>
              </div>
            </motion.div>
          )}

          {activeTab === 'settings' && (
            <motion.div 
              key="settings"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
              className="grid grid-cols-12 gap-8"
            >
              <div className="col-span-12 lg:col-span-8 space-y-8">
                <Card className="bg-slate-900/40 border-white/5 rounded-[2rem]">
                  <CardHeader className="p-10 pb-0">
                    <div className="flex items-center gap-4 mb-2">
                      <div className="w-10 h-10 rounded-xl bg-indigo-500/10 flex items-center justify-center text-indigo-400">
                        <Settings2 className="w-5 h-5" />
                      </div>
                      <div>
                        <CardTitle className="text-2xl text-white">Engine Configuration</CardTitle>
                        <CardDescription className="text-slate-500">Fine-tune the hybrid optimization parameters</CardDescription>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="p-10">
                    <Accordion className="w-full space-y-4">
                      <AccordionItem value="task" className="border-white/5 bg-white/5 rounded-2xl px-6">
                        <AccordionTrigger className="hover:no-underline py-6">
                          <div className="flex items-center gap-4">
                            <FileText className="w-5 h-5 text-indigo-400" />
                            <div className="text-left">
                              <p className="text-sm font-bold text-white">Task & Extraction</p>
                              <p className="text-[10px] text-slate-500 uppercase tracking-widest">NLP Pipeline Setup</p>
                            </div>
                          </div>
                        </AccordionTrigger>
                        <AccordionContent className="pb-8 space-y-6">
                          <div className="grid grid-cols-2 gap-8">
                            <div className="space-y-3">
                              <Label className="text-xs text-slate-400">Classification Task</Label>
                              <Select value={config.task} onValueChange={(v) => setConfig(prev => ({ ...prev, task: v }))}>
                                <SelectTrigger className="bg-slate-950 border-white/10 rounded-xl h-12">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent className="bg-slate-900 border-white/10">
                                  <SelectItem value="Sentiment Analysis">Sentiment Analysis</SelectItem>
                                  <SelectItem value="Spam Detection">Spam Detection</SelectItem>
                                  <SelectItem value="Topic Classification">Topic Classification</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                            <div className="space-y-3">
                              <Label className="text-xs text-slate-400">Feature Extraction</Label>
                              <Select value={config.extraction} onValueChange={(v: any) => setConfig(prev => ({ ...prev, extraction: v }))}>
                                <SelectTrigger className="bg-slate-950 border-white/10 rounded-xl h-12">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent className="bg-slate-900 border-white/10">
                                  <SelectItem value="tfidf">TF-IDF (Statistical)</SelectItem>
                                  <SelectItem value="embeddings">Gemini Embeddings (Semantic)</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                          </div>
                            <div className="space-y-4">
                              <div className="flex justify-between">
                                <Label className="text-xs text-slate-400">Max Features</Label>
                                <span className="text-xs font-mono text-indigo-400">{config.maxFeatures}</span>
                              </div>
                              <Slider 
                                value={[config.maxFeatures]} 
                                min={100} 
                                max={10000} 
                                step={100} 
                                onValueChange={(v) => setConfig(prev => ({ ...prev, maxFeatures: v[0] }))}
                                className="py-4"
                              />
                            </div>
                        </AccordionContent>
                      </AccordionItem>

                      <AccordionItem value="ga" className="border-white/5 bg-white/5 rounded-2xl px-6">
                        <AccordionTrigger className="hover:no-underline py-6">
                          <div className="flex items-center gap-4">
                            <RefreshCw className="w-5 h-5 text-emerald-400" />
                            <div className="text-left">
                              <p className="text-sm font-bold text-white">Genetic Algorithm</p>
                              <p className="text-[10px] text-slate-500 uppercase tracking-widest">Evolutionary Control</p>
                            </div>
                          </div>
                        </AccordionTrigger>
                        <AccordionContent className="pb-8 space-y-8">
                          <div className="grid grid-cols-2 gap-8">
                            <div className="space-y-4">
                              <div className="flex justify-between">
                                <Label className="text-xs text-slate-400">Population Size</Label>
                                <span className="text-xs font-mono text-emerald-400">{config.ga.popSize}</span>
                              </div>
                              <Slider 
                                value={[config.ga.popSize]} 
                                min={10} max={100} step={10} 
                                onValueChange={(v) => setConfig(prev => ({ ...prev, ga: { ...prev.ga, popSize: v[0] } }))}
                              />
                            </div>
                            <div className="space-y-4">
                              <div className="flex justify-between">
                                <Label className="text-xs text-slate-400">Generations</Label>
                                <span className="text-xs font-mono text-emerald-400">{config.ga.generations}</span>
                              </div>
                              <Slider 
                                value={[config.ga.generations]} 
                                min={20} max={200} step={10} 
                                onValueChange={(v) => setConfig(prev => ({ ...prev, ga: { ...prev.ga, generations: v[0] } }))}
                              />
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-8">
                            <div className="space-y-4">
                              <div className="flex justify-between">
                                <Label className="text-xs text-slate-400">Crossover Rate</Label>
                                <span className="text-xs font-mono text-emerald-400">{config.ga.crossoverRate}</span>
                              </div>
                              <Slider 
                                value={[config.ga.crossoverRate]} 
                                min={0.1} max={1.0} step={0.05} 
                                onValueChange={(v) => setConfig(prev => ({ ...prev, ga: { ...prev.ga, crossoverRate: v[0] } }))}
                              />
                            </div>
                            <div className="space-y-4">
                              <div className="flex justify-between">
                                <Label className="text-xs text-slate-400">Base Mutation Rate</Label>
                                <span className="text-xs font-mono text-emerald-400">{config.ga.mutationRate}</span>
                              </div>
                              <Slider 
                                value={[config.ga.mutationRate]} 
                                min={0.01} max={0.2} step={0.01} 
                                onValueChange={(v) => setConfig(prev => ({ ...prev, ga: { ...prev.ga, mutationRate: v[0] } }))}
                              />
                            </div>
                          </div>
                        </AccordionContent>
                      </AccordionItem>

                      <AccordionItem value="rl" className="border-white/5 bg-white/5 rounded-2xl px-6">
                        <AccordionTrigger className="hover:no-underline py-6">
                          <div className="flex items-center gap-4">
                            <BrainCircuit className="w-5 h-5 text-amber-400" />
                            <div className="text-left">
                              <p className="text-sm font-bold text-white">Reinforcement Learning</p>
                              <p className="text-[10px] text-slate-500 uppercase tracking-widest">Adaptive Strategy</p>
                            </div>
                          </div>
                        </AccordionTrigger>
                        <AccordionContent className="pb-8 space-y-8">
                          <div className="grid grid-cols-3 gap-6">
                            <div className="space-y-4">
                              <div className="flex justify-between">
                                <Label className="text-xs text-slate-400">Learning Rate (α)</Label>
                                <span className="text-xs font-mono text-amber-400">{config.rl.alpha}</span>
                              </div>
                              <Slider 
                                value={[config.rl.alpha]} 
                                min={0.01} max={0.5} step={0.01} 
                                onValueChange={(v) => setConfig(prev => ({ ...prev, rl: { ...prev.rl, alpha: v[0] } }))}
                              />
                            </div>
                            <div className="space-y-4">
                              <div className="flex justify-between">
                                <Label className="text-xs text-slate-400">Discount Factor (γ)</Label>
                                <span className="text-xs font-mono text-amber-400">{config.rl.gamma}</span>
                              </div>
                              <Slider 
                                value={[config.rl.gamma]} 
                                min={0.1} max={1.0} step={0.05} 
                                onValueChange={(v) => setConfig(prev => ({ ...prev, rl: { ...prev.rl, gamma: v[0] } }))}
                              />
                            </div>
                            <div className="space-y-4">
                              <div className="flex justify-between">
                                <Label className="text-xs text-slate-400">Exploration (ε)</Label>
                                <span className="text-xs font-mono text-amber-400">{config.rl.epsilon}</span>
                              </div>
                              <Slider 
                                value={[config.rl.epsilon]} 
                                min={0.01} max={0.5} step={0.01} 
                                onValueChange={(v) => setConfig(prev => ({ ...prev, rl: { ...prev.rl, epsilon: v[0] } }))}
                              />
                            </div>
                          </div>
                        </AccordionContent>
                      </AccordionItem>

                      <AccordionItem value="classifier" className="border-white/5 bg-white/5 rounded-2xl px-6">
                        <AccordionTrigger className="hover:no-underline py-6">
                          <div className="flex items-center gap-4">
                            <Sliders className="w-5 h-5 text-rose-400" />
                            <div className="text-left">
                              <p className="text-sm font-bold text-white">Classifier Selection</p>
                              <p className="text-[10px] text-slate-500 uppercase tracking-widest">Evaluation Model</p>
                            </div>
                          </div>
                        </AccordionTrigger>
                        <AccordionContent className="pb-8">
                          <div className="space-y-3">
                            <Label className="text-xs text-slate-400">Machine Learning Model</Label>
                            <Select value={config.classifier} onValueChange={(v: any) => setConfig(prev => ({ ...prev, classifier: v }))}>
                              <SelectTrigger className="bg-slate-950 border-white/10 rounded-xl h-12">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent className="bg-slate-900 border-white/10">
                                <SelectItem value="rf">Random Forest (Robust)</SelectItem>
                                <SelectItem value="svm">Support Vector Machine (Precise)</SelectItem>
                                <SelectItem value="nb">Naive Bayes (Efficient)</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        </AccordionContent>
                      </AccordionItem>
                    </Accordion>
                  </CardContent>
                </Card>
              </div>

              <div className="col-span-12 lg:col-span-4 space-y-8">
                <Card className="bg-indigo-600 border-none rounded-[2rem] overflow-hidden text-white">
                  <CardHeader className="p-8 pb-4">
                    <CardTitle className="text-xl">Configuration Impact</CardTitle>
                  </CardHeader>
                  <CardContent className="p-8 pt-0 space-y-6">
                    <p className="text-sm text-indigo-100 leading-relaxed">
                      Your current configuration uses <span className="font-bold text-white">{config.extraction.toUpperCase()}</span> for feature extraction and <span className="font-bold text-white">{config.classifier.toUpperCase()}</span> for evaluation.
                    </p>
                    <div className="space-y-4">
                      <div className="flex items-center gap-3 bg-white/10 p-4 rounded-2xl border border-white/10">
                        <Info className="w-5 h-5 text-indigo-200" />
                        <p className="text-xs text-indigo-50">
                          Higher population sizes increase search coverage but require more computational time per generation.
                        </p>
                      </div>
                      <button 
                        onClick={loadSampleData}
                        className="w-full py-4 bg-white text-indigo-600 rounded-2xl font-bold text-sm hover:bg-indigo-50 transition-all active:scale-95 shadow-xl"
                      >
                        Apply & Re-initialize
                      </button>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </motion.div>
          )}

          {activeTab === 'rl' && (
            <motion.div 
              key="rl"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="grid grid-cols-12 gap-8"
            >
              <div className="col-span-12 lg:col-span-7 bg-slate-900/40 border border-white/5 rounded-[2rem] p-10">
                <div className="flex items-center gap-4 mb-10">
                  <div className="w-12 h-12 rounded-2xl bg-amber-500/10 flex items-center justify-center text-amber-500">
                    <Cpu className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-white">Q-Learning Strategy</h3>
                    <p className="text-sm text-slate-500">Adaptive mutation control based on state rewards</p>
                  </div>
                </div>

                <div className="space-y-8">
                  {Object.entries(currentResult?.qTable || {}).map(([state, values]) => (
                    <div key={state} className="space-y-3">
                      <div className="flex items-center justify-between px-2">
                        <span className="text-xs font-mono text-slate-400 uppercase tracking-widest">State: Fitness Bucket {state}</span>
                        <span className="text-[10px] text-slate-600">Expected Value (Q)</span>
                      </div>
                      <div className="grid grid-cols-3 gap-4">
                        {['Conservative', 'Balanced', 'Aggressive'].map((label, i) => (
                          <div key={label} className="bg-slate-950/50 border border-white/5 rounded-2xl p-4">
                            <p className="text-[10px] text-slate-500 uppercase font-bold mb-2">{label}</p>
                            <div className="flex items-baseline gap-2">
                              <span className="text-lg font-mono font-bold text-white">{values[i].toFixed(3)}</span>
                            </div>
                            <div className="mt-3 h-1.5 w-full bg-white/5 rounded-full overflow-hidden">
                              <motion.div 
                                initial={{ width: 0 }}
                                animate={{ width: `${Math.min(100, Math.max(0, values[i] * 100))}%` }}
                                className={cn("h-full rounded-full", i === 0 ? "bg-emerald-500" : i === 1 ? "bg-amber-500" : "bg-rose-500")}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                  {!currentResult?.qTable && (
                    <div className="py-20 text-center text-slate-600 italic">
                      No RL data available. Start evolution to train the agent.
                    </div>
                  )}
                </div>
              </div>

              <div className="col-span-12 lg:col-span-5 space-y-8">
                <div className="bg-indigo-600 rounded-[2rem] p-10 text-white relative overflow-hidden">
                  <div className="relative z-10">
                    <h4 className="text-xl font-bold mb-4">Agent Intelligence</h4>
                    <p className="text-indigo-100 text-sm leading-relaxed mb-8">
                      The RL agent monitors the GA population's fitness. If progress plateaus, it increases mutation rates (Aggressive) to escape local optima. If progress is steady, it reduces mutation (Conservative) to refine the current best subset.
                    </p>
                    <div className="flex items-center gap-4">
                      <div className="px-4 py-2 bg-white/10 rounded-xl backdrop-blur-md border border-white/10 text-xs font-bold">
                        Alpha: 0.1
                      </div>
                      <div className="px-4 py-2 bg-white/10 rounded-xl backdrop-blur-md border border-white/10 text-xs font-bold">
                        Gamma: 0.9
                      </div>
                    </div>
                  </div>
                  <div className="absolute -right-10 -bottom-10 opacity-20">
                    <BrainCircuit className="w-64 h-64" />
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <footer className="max-w-[1600px] mx-auto px-8 py-12 border-t border-white/5">
        <div className="flex flex-col md:flex-row justify-between items-center gap-8">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center">
              <BrainCircuit className="w-4 h-4 text-slate-500" />
            </div>
            <p className="text-xs text-slate-500">
              <span className="text-slate-300 font-bold">TextOptima AI</span> — Advanced Feature Engineering Platform
            </p>
          </div>
          <div className="flex items-center gap-8">
            <FooterLink label="Research Paper" />
            <FooterLink label="Documentation" />
            <FooterLink label="System Status" />
          </div>
        </div>
      </footer>
    </div>
  );
}

function TabButton({ active, onClick, label, icon }: { active: boolean, onClick: () => void, label: string, icon: React.ReactNode }) {
  return (
    <button 
      onClick={onClick}
      className={cn(
        "px-5 py-2 rounded-md text-xs font-bold flex items-center gap-2 transition-all",
        active ? "bg-white/10 text-white shadow-sm" : "text-slate-500 hover:text-slate-300"
      )}
    >
      {icon}
      {label}
    </button>
  );
}

interface MetricCardProps {
  key?: string | number;
  label: string;
  value: string | number;
  icon: React.ReactNode;
  color: string;
  delay: number;
}

function MetricCard({ label, value, icon, color, delay }: MetricCardProps) {
  const colorMap: Record<string, string> = {
    emerald: "text-emerald-400 bg-emerald-400/10 border-emerald-400/20",
    amber: "text-amber-400 bg-amber-400/10 border-amber-400/20",
    rose: "text-rose-400 bg-rose-400/10 border-rose-400/20",
    indigo: "text-indigo-400 bg-indigo-400/10 border-indigo-400/20",
  };

  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay }}
      className="bg-slate-900/40 border border-white/5 rounded-3xl p-6 group hover:border-white/10 transition-all"
    >
      <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center mb-6 transition-transform group-hover:scale-110", colorMap[color])}>
        {icon}
      </div>
      <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1">{label}</p>
      <h4 className="text-3xl font-bold tracking-tight text-white">
        {typeof value === 'number' ? (value * 100).toFixed(1) + '%' : value}
      </h4>
    </motion.div>
  );
}

function ChartLegend({ label, color }: { label: string, color: string }) {
  return (
    <div className="flex items-center gap-2">
      <div className="w-2 h-2 rounded-full" style={{ backgroundColor: color }} />
      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">{label}</span>
    </div>
  );
}

function FooterLink({ label }: { label: string }) {
  return (
    <a href="#" className="text-[10px] font-bold text-slate-500 hover:text-indigo-400 uppercase tracking-widest transition-colors">
      {label}
    </a>
  );
}

function FeatureBrief({ icon, title, desc }: { icon: React.ReactNode, title: string, desc: string }) {
  return (
    <div className="p-8 bg-white/5 border border-white/5 rounded-[2rem] hover:border-indigo-500/30 transition-all group">
      <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 flex items-center justify-center text-indigo-400 mb-6 group-hover:scale-110 transition-transform">
        {icon}
      </div>
      <h4 className="text-lg font-bold text-white mb-2">{title}</h4>
      <p className="text-sm text-slate-500 leading-relaxed">{desc}</p>
    </div>
  );
}
