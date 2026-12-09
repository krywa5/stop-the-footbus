import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthModal } from '@/components/auth/AuthModal';

describe('AuthModal — Registration and Login Form Validation', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('registers a new user cleanly when valid values are typed into Imię, Nick, Email, and Hasło', async () => {
    const onOpenChange = vi.fn();
    const queryClient = new QueryClient();

    render(
      <QueryClientProvider client={queryClient}>
        <AuthModal open={true} onOpenChange={onOpenChange} />
      </QueryClientProvider>,
    );

    // Switch to Rejestracja tab using Radix pointer/mouse/click sequence
    const registerTab = screen.getByRole('tab', { name: /rejestracja/i });
    fireEvent.mouseDown(registerTab);
    fireEvent.click(registerTab);

    const firstNameInput = await screen.findByLabelText(/imię/i);
    const nickInput = screen.getByLabelText(/nick/i);
    const emailInput = screen.getByLabelText(/adres e-mail/i);
    const passwordInput = screen.getByLabelText(/hasło/i);

    fireEvent.change(firstNameInput, { target: { value: 'Robert' } });
    fireEvent.change(nickInput, { target: { value: 'Lewy9' } });
    fireEvent.change(emailInput, { target: { value: 'robert@footbus.pl' } });
    fireEvent.change(passwordInput, { target: { value: 'tajnehaslo123' } });

    const submitBtn = screen.getByRole('button', {
      name: /załóż darmowe konto/i,
    });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    expect(screen.queryByText(/required/i)).not.toBeInTheDocument();
  });

  it('shows Polish Zod error messages when submitted empty, never English "Required"', async () => {
    const onOpenChange = vi.fn();
    const queryClient = new QueryClient();

    render(
      <QueryClientProvider client={queryClient}>
        <AuthModal open={true} onOpenChange={onOpenChange} />
      </QueryClientProvider>,
    );

    const registerTab = screen.getByRole('tab', { name: /rejestracja/i });
    fireEvent.mouseDown(registerTab);
    fireEvent.click(registerTab);

    const submitBtn = await screen.findByRole('button', {
      name: /załóż darmowe konto/i,
    });
    fireEvent.click(submitBtn);

    expect(
      await screen.findByText('Imię musi mieć min. 2 znaki'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Podaj poprawny adres e-mail'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Hasło musi mieć minimum 6 znaków'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/required/i)).not.toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});
