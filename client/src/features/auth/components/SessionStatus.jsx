import { useDispatch, useSelector } from 'react-redux';
import { bootstrapSession } from '../authSlice';

export default function SessionStatus({ label = 'Verifying session...', embedded = false }) {
  const dispatch = useDispatch();
  const error = useSelector((state) => state.auth.sessionError);
  const heightClass = embedded ? 'min-h-[55dvh]' : 'min-h-dvh';

  return (
    <div className={`grid ${heightClass} place-items-center bg-[#faf7f2] px-4 py-10`} role="status">
      {error ? (
        <div className="flex max-w-md flex-col items-center gap-4 text-center">
          <p className="text-sm font-medium text-[#14211d]">
            We could not verify your session. Please try again.
          </p>
          <button
            type="button"
            className="inline-flex min-h-11 items-center justify-center rounded-full bg-[#0b3b2c] px-6 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#124e3b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0b3b2c] cursor-pointer"
            onClick={() => dispatch(bootstrapSession())}
          >
            Try again
          </button>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 text-center">
          <div
            aria-hidden="true"
            className="h-8 w-8 animate-spin rounded-full border-2 border-[#0b3b2c] border-t-transparent"
          />
          <span className="text-xs font-semibold text-[#596b63]">{label}</span>
        </div>
      )}
    </div>
  );
}
