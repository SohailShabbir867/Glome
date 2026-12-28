import { useDispatch, useSelector } from 'react-redux';
import { bootstrapSession } from '../authSlice';

export default function SessionStatus() {
  const dispatch = useDispatch();
  const error = useSelector((state) => state.auth.sessionError);
  return (
    <div className="grid min-h-screen place-items-center bg-[#faf7f2]" role="status">
      {error ? (
        <div className="flex flex-col items-center gap-3">
          <p>We could not verify your session. Please try again.</p>
          <button type="button" className="underline" onClick={() => dispatch(bootstrapSession())}>Try again</button>
        </div>
      ) : <span>Verifying session...</span>}
    </div>
  );
}
