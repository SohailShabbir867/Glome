import { toast } from 'sonner';
import { api, getErrorMessage } from '@/lib/api';

// Files behind a sign-in (CSV exports, PDF invoices) cannot be plain links because the token is
// sent in a header. So they are fetched, turned into a blob, and saved.
export const downloadFile = async (path, filename, params) => {
  try {
    const res = await api.get(path, { params, responseType: 'blob' });
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  } catch (e) {
    toast.error(getErrorMessage(e));
  }
};

export const openPdf = async (path) => {
  try {
    const res = await api.get(path, { responseType: 'blob' });
    window.open(URL.createObjectURL(res.data), '_blank', 'noopener');
  } catch (e) {
    toast.error(getErrorMessage(e));
  }
};
