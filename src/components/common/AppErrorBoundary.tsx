import type { ErrorInfo, ReactNode } from 'react';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

type AppErrorBoundaryProps = {
  children: ReactNode;
};

type AppErrorBoundaryState = {
  hasError: boolean;
  errorMessage: string | null;
};

class AppErrorBoundary extends React.Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  state: AppErrorBoundaryState = {
    hasError: false,
    errorMessage: null,
  };

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message,
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // Keep explicit logging for later crash-report integrations (Sentry/Crashlytics).
    console.error('Unhandled app error:', error, info.componentStack);
  }

  reset = (): void => {
    this.setState({ hasError: false, errorMessage: null });
  };

  render(): ReactNode {
    if (this.state.hasError) {
      return <CrashFallback onRetry={this.reset} message={this.state.errorMessage} />;
    }
    return this.props.children;
  }
}

function CrashFallback({ onRetry, message }: { onRetry: () => void; message: string | null }) {
  return (
    <View style={styles.root}>
      <Text style={styles.illustration}>🛠️</Text>
      <Text style={styles.title}>Something went wrong</Text>
      <Text style={styles.subtitle}>
        We hit an unexpected issue. Try again and continue where you left off.
      </Text>
      {message ? <Text style={styles.detail}>{message}</Text> : null}
      <Pressable style={styles.button} onPress={onRetry}>
        <Text style={styles.buttonLabel}>Try Again</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    backgroundColor: '#F8F9FE',
  },
  illustration: {
    fontSize: 56,
  },
  title: {
    marginTop: 16,
    fontSize: 24,
    fontWeight: '800',
    color: '#1A1A2E',
    textAlign: 'center',
  },
  subtitle: {
    marginTop: 10,
    fontSize: 14,
    color: '#4B5563',
    textAlign: 'center',
    lineHeight: 20,
  },
  detail: {
    marginTop: 10,
    fontSize: 12,
    color: '#6B7280',
    textAlign: 'center',
  },
  button: {
    marginTop: 22,
    backgroundColor: '#6C63FF',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 22,
  },
  buttonLabel: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 15,
  },
});

export default AppErrorBoundary;
