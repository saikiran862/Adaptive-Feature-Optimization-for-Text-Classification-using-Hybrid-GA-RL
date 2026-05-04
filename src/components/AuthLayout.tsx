import React from 'react';
import { motion } from 'motion/react';

interface AuthLayoutProps {
  children: React.ReactNode;
  title: string;
  subtitle: string;
}

export const AuthLayout: React.FC<AuthLayoutProps> = ({ children, title, subtitle }) => {
  return (
    <div className="min-h-screen bg-white flex flex-col md:flex-row font-sans overflow-hidden">
      {/* Visual Side */}
      <div className="hidden md:flex md:w-1/2 bg-[#0a0a0a] p-12 flex-col justify-between relative overflow-hidden">
        <div className="relative z-10">
          <div className="w-12 h-12 bg-white rounded-full flex items-center justify-center mb-12">
            <div className="w-6 h-6 bg-[#0a0a0a] rounded-sm rotate-45" />
          </div>
          <h2 className="text-6xl font-semibold text-white leading-[0.9] tracking-tighter mb-6">
            DESIGN<br />SYSTEM<br />OPTIMA
          </h2>
          <p className="text-slate-400 max-w-xs text-lg font-light leading-relaxed">
            Automate your workflow with our next-generation design and development platform.
          </p>
        </div>

        <div className="relative z-10 flex items-center gap-4">
          <div className="flex -space-x-3">
            {[1, 2, 3, 4].map((i) => (
              <img
                key={i}
                src={`https://picsum.photos/seed/user${i}/100/100`}
                className="w-10 h-10 rounded-full border-2 border-[#0a0a0a]"
                alt="User"
                referrerPolicy="no-referrer"
              />
            ))}
          </div>
          <p className="text-slate-500 text-sm">Joined by 10k+ developers</p>
        </div>

        {/* Decorative elements */}
        <div className="absolute top-[-10%] right-[-10%] w-96 h-96 bg-indigo-600/20 rounded-full blur-3xl" />
        <div className="absolute bottom-[-10%] left-[-10%] w-96 h-96 bg-emerald-600/10 rounded-full blur-3xl" />
      </div>

      {/* Form Side */}
      <div className="w-full md:w-1/2 flex items-center justify-center p-8 md:p-16 bg-white">
        <motion.div 
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          className="w-full max-w-md"
        >
          <div className="mb-10">
            <h1 className="text-4xl font-semibold text-[#1a1a1a] tracking-tight mb-3">{title}</h1>
            <p className="text-slate-500 text-lg font-light">{subtitle}</p>
          </div>
          {children}
        </motion.div>
      </div>
    </div>
  );
};
