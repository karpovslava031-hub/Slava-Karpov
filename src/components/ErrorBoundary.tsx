import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Произошла непредвиденная ошибка.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Application ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      let friendlyMessage = 'Возникла техническая ошибка при обращении к данным.';
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed?.error) {
          friendlyMessage = `Ошибка доступа к данным (${parsed.operationType || 'запрос'}). Проверьте права доступа или обновите страницу.`;
        }
      } catch {
        // Keep default friendly message
      }

      return (
        <div className="min-h-screen flex items-center justify-center px-6 py-16 bg-[#F9F9F7] dark:bg-[#111210] text-[#141413] dark:text-[#ECECE8]">
          <div className="max-w-lg w-full border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#1A1B18] p-8 rounded-xl space-y-4">
            <h1 className="font-serif text-3xl font-semibold">Что-то пошло не так</h1>
            <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
              {friendlyMessage}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-sm font-medium bg-[#1B4332] text-white dark:bg-[#8BA89A] dark:text-[#111210] rounded-lg hover:opacity-90 transition-opacity"
            >
              Обновить страницу
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
