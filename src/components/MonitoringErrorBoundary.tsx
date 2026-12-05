import React from 'react';
import { recordSanitizedHealthSignal } from '../monitoring/monitoringClient';

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
}

export class MonitoringErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error): void {
    const safeCode = error?.message?.startsWith('{') ? 'FIRESTORE_PERMISSION_OR_QUERY' : 'REACT_RENDER_ERROR';
    void recordSanitizedHealthSignal('app_error', safeCode, 'AppRoot');
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F7F5EE] text-[#192A24] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white rounded-2xl border border-[#1B5E43]/20 p-6 shadow-md space-y-3 text-center">
            <h2 className="text-lg font-bold text-[#0F382A]">Terjadi Gangguan Tampilan</h2>
            <p className="text-sm text-[#4A6156]">
              Data keuangan Anda tetap aman tersimpan di perangkat. Silakan muat ulang aplikasi untuk melanjutkan.
            </p>
            <button
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-xl bg-[#0F382A] text-[#F7F5EE] text-sm font-semibold hover:bg-[#144734]"
            >
              Muat Ulang CUKUP
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
