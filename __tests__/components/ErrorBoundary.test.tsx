import ErrorBoundary from '@/components/ErrorBoundary';
import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BACKUP_KEYS,
  ERASED_BACKUP_KEY,
  REBOOTED_AT_KEY,
  SAVE_KEY,
  SAVED_AT_KEY,
} from '@/services/saveService';
import { createMinimalGameState } from '@/utils/testHelpers';

// Component that throws an error
const ThrowError = ({ shouldThrow }: { shouldThrow: boolean }) => {
  if (shouldThrow) {
    throw new Error('Test error');
  }
  return <div>No error</div>;
};

describe('ErrorBoundary', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    // Suppress console.error for these tests
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('should render children when there is no error', () => {
    render(
      <ErrorBoundary>
        <div>Test content</div>
      </ErrorBoundary>
    );

    expect(screen.getByText('Test content')).toBeInTheDocument();
  });

  it('should catch errors and display error UI', () => {
    render(
      <ErrorBoundary>
        <ThrowError shouldThrow={true} />
      </ErrorBoundary>
    );

    expect(screen.getByText(/FATAL EXCEPTION/i)).toBeInTheDocument();
    expect(screen.getByText(/critical error/i)).toBeInTheDocument();
  });

  it('should display reboot button when error occurs', () => {
    render(
      <ErrorBoundary>
        <ThrowError shouldThrow={true} />
      </ErrorBoundary>
    );

    const rebootButton = screen.getByRole('button', { name: /REBOOT/i });
    expect(rebootButton).toBeInTheDocument();
  });

  const mockReload = () => {
    const reloadMock = vi.fn();
    Object.defineProperty(window, 'location', {
      value: { reload: reloadMock },
      writable: true,
      configurable: true,
    });
    return reloadMock;
  };

  it('REBOOT reloads and leaves the save exactly as it was', async () => {
    const user = userEvent.setup();
    const save = JSON.stringify(createMinimalGameState());
    localStorage.setItem(SAVE_KEY, save);
    localStorage.setItem(SAVED_AT_KEY, String(Date.now() - 3 * 60000));
    const reloadMock = mockReload();

    render(
      <ErrorBoundary>
        <ThrowError shouldThrow={true} />
      </ErrorBoundary>
    );
    expect(screen.getByText(/Your save is safe\. Last saved 3 min ago/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^REBOOT$/ }));
    expect(localStorage.getItem(SAVE_KEY)).toBe(save);
    expect(reloadMock).toHaveBeenCalledTimes(1);
  });

  it('erasing the save asks twice and keeps a copy', async () => {
    const user = userEvent.setup();
    localStorage.setItem(SAVE_KEY, JSON.stringify(createMinimalGameState()));
    mockReload();

    render(
      <ErrorBoundary>
        <ThrowError shouldThrow={true} />
      </ErrorBoundary>
    );
    await user.click(screen.getByRole('button', { name: /Erase save and start over/i }));
    expect(localStorage.getItem(SAVE_KEY)).not.toBeNull();
    await user.click(screen.getByRole('button', { name: /Click again to erase/i }));
    expect(localStorage.getItem(SAVE_KEY)).toBeNull();
    expect(localStorage.getItem(ERASED_BACKUP_KEY)).not.toBeNull();
  });

  it('offers an earlier save when it crashes again right after a reboot', async () => {
    const user = userEvent.setup();
    const older = createMinimalGameState();
    older.resources.level = 7;
    localStorage.setItem(SAVE_KEY, '{broken');
    localStorage.setItem(BACKUP_KEYS[0], JSON.stringify(older));
    sessionStorage.setItem(REBOOTED_AT_KEY, String(Date.now() - 5000));
    mockReload();

    render(
      <ErrorBoundary>
        <ThrowError shouldThrow={true} />
      </ErrorBoundary>
    );
    await user.click(screen.getByRole('button', { name: /LOAD EARLIER SAVE/ }));
    expect(JSON.parse(localStorage.getItem(SAVE_KEY) as string).resources.level).toBe(7);
  });

  it('a panel boundary closes only the broken panel', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(
      <ErrorBoundary scope="panel" onClose={onClose}>
        <ThrowError shouldThrow={true} />
      </ErrorBoundary>
    );
    expect(screen.queryByText(/FATAL EXCEPTION/)).toBeNull();
    await user.click(screen.getByRole('button', { name: /CLOSE PANEL/ }));
    expect(onClose).toHaveBeenCalled();
  });

  it('should log error details to console', () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    render(
      <ErrorBoundary>
        <ThrowError shouldThrow={true} />
      </ErrorBoundary>
    );

    // ErrorBoundary logs errors - just verify it was called
    expect(consoleErrorSpy).toHaveBeenCalled();
  });

  it('should handle localStorage errors gracefully', async () => {
    const user = userEvent.setup();

    // Mock localStorage.removeItem to throw error
    const originalRemoveItem = localStorage.removeItem;
    localStorage.removeItem = vi.fn(() => {
      throw new Error('Storage error');
    });

    const reloadMock = vi.fn();
    Object.defineProperty(window, 'location', {
      value: { reload: reloadMock },
      writable: true,
    });

    render(
      <ErrorBoundary>
        <ThrowError shouldThrow={true} />
      </ErrorBoundary>
    );

    const rebootButton = screen.getByRole('button', { name: /REBOOT/i });
    await user.click(rebootButton);

    // Should still reload even if localStorage fails
    expect(reloadMock).toHaveBeenCalledTimes(1);

    // Restore
    localStorage.removeItem = originalRemoveItem;
  });

  it('should display error message styling', () => {
    render(
      <ErrorBoundary>
        <ThrowError shouldThrow={true} />
      </ErrorBoundary>
    );

    const heading = screen.getByText(/FATAL EXCEPTION/i);
    expect(heading).toHaveClass('text-6xl');

    const button = screen.getByRole('button', { name: /REBOOT/i });
    expect(button).toHaveClass('border-red-600');
  });
});
