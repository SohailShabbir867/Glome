import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck } from 'lucide-react';
import { get, post } from '@/lib/api';
import { timeAgo } from '@/lib/format';

// New orders, low stock and messages show up here without a page reload (checked every minute).
export default function NotificationBell() {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data } = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => (await get('/account/notifications')).data,
    refetchInterval: 60 * 1000,
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['notifications'] });
  const readOne = useMutation({ mutationFn: (id) => post(`/account/notifications/${id}/read`), onSuccess: refresh });
  const readAll = useMutation({ mutationFn: () => post('/account/notifications/read-all'), onSuccess: refresh });

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const unread = data?.unread || 0;

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
        aria-expanded={open}
        className="relative grid h-11 w-11 place-items-center rounded-full hover:bg-forest/5"
      >
        <Bell className="h-5 w-5 text-forest" />
        {unread > 0 && <span className="absolute right-1 top-1 grid h-5 min-w-5 place-items-center rounded-full bg-danger px-1 text-xs font-bold text-white tabular">{unread > 9 ? '9+' : unread}</span>}
      </button>

      {open && (
        <div className="anim-pop absolute right-0 top-14 z-50 w-[min(92vw,24rem)] overflow-hidden rounded-2xl border border-line bg-white shadow-pop">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="font-serif text-lg font-bold text-forest">Notifications</p>
            {unread > 0 && (
              <button onClick={() => readAll.mutate()} className="flex items-center gap-1.5 text-sm font-semibold text-caramel hover:underline">
                <CheckCheck className="h-4 w-4" aria-hidden /> Mark all read
              </button>
            )}
          </div>
          <ul className="thin-scroll max-h-96 overflow-y-auto">
            {(data?.items || []).length === 0 && <li className="px-4 py-10 text-center text-sm text-ink-muted">You are all caught up.</li>}
            {(data?.items || []).map((n) => (
              <li key={n._id}>
                <button
                  onClick={() => {
                    if (!n.read) readOne.mutate(n._id);
                    setOpen(false);
                    if (n.link) navigate(n.link);
                  }}
                  className={`flex w-full gap-3 border-b border-line/60 px-4 py-3 text-left last:border-0 hover:bg-cream ${n.read ? '' : 'bg-caramel-light/50'}`}
                >
                  <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.read ? 'bg-transparent' : 'bg-caramel'}`} aria-hidden />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-forest">{n.title}</span>
                    {n.body && <span className="line-clamp-2 block text-sm text-ink-muted">{n.body}</span>}
                    <span className="mt-0.5 block text-xs text-ink-light">{timeAgo(n.createdAt)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
