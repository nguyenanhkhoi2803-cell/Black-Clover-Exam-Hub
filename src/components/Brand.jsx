import React from 'react';
import { Clover } from 'lucide-react';

export function Brand({ compact = false }) {
  return <div className="brand-lockup">
    <div className="brand-mark"><Clover size={compact ? 22 : 27} strokeWidth={2.5} /></div>
    {!compact && <div className="brand-word"><strong>BLACK CLOVER</strong><span>EXAMHUB · LEARN & GROW</span></div>}
  </div>;
}
