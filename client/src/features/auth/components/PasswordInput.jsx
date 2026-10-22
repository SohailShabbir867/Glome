import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Input } from '@/components/ui';

export default function PasswordInput({ label = 'Password', ...props }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="relative">
      <Input label={label} type={shown ? 'text' : 'password'} className="pr-12" {...props} />
      <button
        type="button"
        onClick={() => setShown((s) => !s)}
        aria-label={shown ? 'Hide password' : 'Show password'}
        aria-pressed={shown}
        className="absolute right-1.5 top-[30px] grid h-10 w-10 place-items-center rounded-full text-ink-light hover:text-forest"
      >
        {shown ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}
