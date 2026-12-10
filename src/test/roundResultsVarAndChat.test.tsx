import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { RoundResultsTable } from '@/components/game/RoundResultsTable';
import type { RoomChatMessage, RoomParticipant, RoundRecord } from '@/types/game';

const participants: RoomParticipant[] = [
  {
    participantId: 'p1',
    userId: 'u1',
    guestToken: 'g1',
    displayName: 'Host',
    avatarUrl: null,
    rankPoints: 25,
    isHost: true,
    isConnected: true,
    totalScore: 20,
    hasSubmittedCurrentRound: true,
    filledCountCurrentRound: 1,
  },
  {
    participantId: 'p2',
    userId: 'u2',
    guestToken: 'g2',
    displayName: 'Rywal',
    avatarUrl: null,
    rankPoints: 10,
    isHost: false,
    isConnected: true,
    totalScore: 0,
    hasSubmittedCurrentRound: true,
    filledCountCurrentRound: 1,
  },
];

function makeRound(withChallenge = false): RoundRecord {
  return {
    roundNumber: 1,
    letter: 'S',
    startedAt: '2026-12-10T18:00:00Z',
    endedAt: '2026-12-10T18:01:00Z',
    submissions: {
      p1: { term: 'Spalony' },
      p2: { term: 'Siatkonoga' },
    },
    results: {
      p1: {
        term: {
          rawInput: 'Spalony',
          normalizedEntity: 'spalony',
          canonicalName: 'Spalony',
          isValid: true,
          points: 20,
          source: 'dictionary',
        },
      },
      p2: {
        term: {
          rawInput: 'Siatkonoga',
          normalizedEntity: '',
          canonicalName: 'Siatkonoga',
          isValid: false,
          points: 0,
          source: 'invalid',
        },
      },
    },
    roundScores: { p1: 20, p2: 0 },
    varChallenges: withChallenge
      ? [
          {
            id: '1:p2:term',
            roundNumber: 1,
            targetParticipantId: 'p2',
            targetDisplayName: 'Rywal',
            category: 'term',
            rawInput: 'Siatkonoga',
            proposedValid: true,
            reason: 'Popularna gra treningowa piłkarzy na obozach.',
            initiatedByParticipantId: 'p2',
            initiatedByDisplayName: 'Rywal',
            votesApprove: ['p2'],
            votesReject: [],
            resolved: false,
          },
        ]
      : [],
    readyForNextRound: [],
  };
}

describe('RoundResultsTable — VAR Mandatory Reason & Player Chat', () => {
  it('requires a reason before submitting a VAR challenge and passes it to onTriggerOrVoteVar', async () => {
    const onTriggerOrVoteVar = vi.fn().mockResolvedValue(undefined);

    render(
      <RoundResultsTable
        mode="multi"
        round={makeRound(false)}
        isFinalRound={false}
        activeCategories={['term']}
        participants={participants}
        currentParticipantId="p2"
        isHost={false}
        chatMessages={[]}
        onSendChatMessage={vi.fn()}
        onTriggerOrVoteVar={onTriggerOrVoteVar}
        onProceedNext={vi.fn()}
      />,
    );

    // Click "Zgłoś VAR" on the second player's answer
    const varButtons = screen.getAllByRole('button', { name: /zgłoś var/i });
    fireEvent.click(varButtons[1]);

    // Modal opens asking for reason
    expect(
      await screen.findByText(/zgłoś odpowiedź do var/i),
    ).toBeInTheDocument();

    // Try submitting without reason -> validation error shown, handler NOT called
    fireEvent.click(
      screen.getByRole('button', { name: /wyślij zgłoszenie var/i }),
    );

    expect(
      await screen.findByText(/podaj powód zgłoszenia var/i),
    ).toBeInTheDocument();
    expect(onTriggerOrVoteVar).not.toHaveBeenCalled();

    // Fill in a valid reason and submit
    const textarea = screen.getByLabelText(/powód zgłoszenia var/i);
    fireEvent.change(textarea, {
      target: { value: 'Piłkarze grają w siatkonogę na rozgrzewce' },
    });

    fireEvent.click(
      screen.getByRole('button', { name: /wyślij zgłoszenie var/i }),
    );

    await waitFor(() => {
      expect(onTriggerOrVoteVar).toHaveBeenCalledWith({
        targetParticipantId: 'p2',
        targetDisplayName: 'Rywal',
        category: 'term',
        voteApproveChange: true,
        reason: 'Piłkarze grają w siatkonogę na rozgrzewce',
      });
    });
  });

  it('displays the VAR reason to other players reviewing the challenge and supports room chat', async () => {
    const onSendChatMessage = vi.fn().mockResolvedValue(undefined);
    const messages: RoomChatMessage[] = [
      {
        id: 'm1',
        participantId: 'p2',
        displayName: 'Rywal',
        text: 'Sprawdźcie mój VAR proszę!',
        roundNumber: 1,
        createdAt: '2026-12-10T18:01:20Z',
      },
    ];

    render(
      <RoundResultsTable
        mode="multi"
        round={makeRound(true)}
        isFinalRound={false}
        activeCategories={['term']}
        participants={participants}
        currentParticipantId="p1"
        isHost={true}
        chatMessages={messages}
        onSendChatMessage={onSendChatMessage}
        onTriggerOrVoteVar={vi.fn()}
        onProceedNext={vi.fn()}
      />,
    );

    // Other player (Host / p1) clearly sees the VAR reason while reviewing
    expect(
      screen.getByText('Popularna gra treningowa piłkarzy na obozach.'),
    ).toBeInTheDocument();

    // Chat message is visible
    expect(screen.getByText('Sprawdźcie mój VAR proszę!')).toBeInTheDocument();

    // Host sends a reply in chat
    const chatInput = screen.getByPlaceholderText(/napisz wiadomość/i);
    fireEvent.change(chatInput, {
      target: { value: 'Zgoda, uznaję to hasło!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /wyślij/i }));

    await waitFor(() => {
      expect(onSendChatMessage).toHaveBeenCalledWith(
        'Zgoda, uznaję to hasło!',
      );
    });
  });
});
