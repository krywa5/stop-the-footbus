import type { Meta, StoryObj } from '@storybook/react';
import { RoundResultsTable } from '@/components/game/RoundResultsTable';
import { PRESET_AVATARS } from '@/lib/utils';

const meta: Meta<typeof RoundResultsTable> = {
  title: 'Game/RoundResultsTable',
  component: RoundResultsTable,
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof RoundResultsTable>;

export const MultiplayerWithActiveVar: Story = {
  args: {
    mode: 'multi',
    isFinalRound: false,
    isHost: true,
    currentParticipantId: 'p1',
    activeCategories: ['player', 'club', 'stadium', 'term'],
    participants: [
      {
        participantId: 'p1',
        userId: 'u1',
        guestToken: 'g1',
        displayName: 'Lewy9',
        avatarUrl: PRESET_AVATARS[1].svgDataUrl,
        rankPoints: 105,
        isHost: true,
        isConnected: true,
        totalScore: 55,
        hasSubmittedCurrentRound: true,
        filledCountCurrentRound: 4,
      },
      {
        participantId: 'p2',
        userId: null,
        guestToken: 'g2',
        displayName: 'TikiTaka',
        avatarUrl: PRESET_AVATARS[0].svgDataUrl,
        rankPoints: 25,
        isHost: false,
        isConnected: true,
        totalScore: 25,
        hasSubmittedCurrentRound: true,
        filledCountCurrentRound: 4,
      },
    ],
    round: {
      roundNumber: 1,
      letter: 'L',
      startedAt: '2026-12-08T18:00:00Z',
      endedAt: '2026-12-08T18:00:45Z',
      submissions: {
        p1: {
          player: 'Lewandowski',
          club: 'Legia Warszawa',
          stadium: 'Luzhniki',
          term: 'Lob',
        },
        p2: {
          player: 'Robert Lewandowski',
          club: 'Liverpool',
          stadium: '',
          term: 'Lewy sierpowy',
        },
      },
      results: {
        p1: {
          player: {
            rawInput: 'Lewandowski',
            normalizedEntity: 'lewandowski',
            canonicalName: 'Robert Lewandowski',
            isValid: true,
            points: 10,
            isDuplicate: true,
            source: 'dictionary',
          },
          club: {
            rawInput: 'Legia Warszawa',
            normalizedEntity: 'legia warszawa',
            canonicalName: 'Legia Warszawa',
            isValid: true,
            points: 15,
            source: 'dictionary',
          },
          stadium: {
            rawInput: 'Luzhniki',
            normalizedEntity: 'luzhniki',
            canonicalName: 'Luzhniki',
            isValid: true,
            points: 20,
            isSoleValidInColumn: true,
            source: 'dictionary',
          },
          term: {
            rawInput: 'Lob',
            normalizedEntity: 'lob',
            canonicalName: 'Lob',
            isValid: true,
            points: 20,
            isSoleValidInColumn: true,
            source: 'dictionary',
          },
        },
        p2: {
          player: {
            rawInput: 'Robert Lewandowski',
            normalizedEntity: 'lewandowski',
            canonicalName: 'Robert Lewandowski',
            isValid: true,
            points: 10,
            isDuplicate: true,
            source: 'dictionary',
          },
          club: {
            rawInput: 'Liverpool',
            normalizedEntity: 'liverpool',
            canonicalName: 'Liverpool',
            isValid: true,
            points: 15,
            source: 'dictionary',
          },
          stadium: {
            rawInput: '',
            normalizedEntity: '',
            canonicalName: '',
            isValid: false,
            points: 0,
            source: 'invalid',
          },
          term: {
            rawInput: 'Lagowanie',
            normalizedEntity: '',
            canonicalName: 'Lagowanie',
            isValid: false,
            points: 0,
            source: 'invalid',
          },
        },
      },
      roundScores: { p1: 65, p2: 25 },
      varChallenges: [
        {
          id: '1:p2:term',
          roundNumber: 1,
          targetParticipantId: 'p2',
          targetDisplayName: 'TikiTaka',
          category: 'term',
          rawInput: 'Lagowanie',
          proposedValid: true,
          initiatedByParticipantId: 'p2',
          votesApprove: ['p2'],
          votesReject: [],
          resolved: false,
        },
      ],
      readyForNextRound: [],
    },
    onTriggerOrVoteVar: () => undefined,
    onProceedNext: () => undefined,
  },
};
