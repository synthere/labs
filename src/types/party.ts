// ============================================================
// Party Types (AIEmployee / AIOrg)
// ============================================================

export type PartyType = 'employee' | 'organization';

export interface Party {
    type: PartyType;
    id: string;
}

export interface PartyWallet {
    party: Party;
    creditBalance: number;
}

export function isValidParty(party: Party | null | undefined): party is Party {
    return (
        party !== null &&
        party !== undefined &&
        (party.type === 'employee' || party.type === 'organization') &&
        typeof party.id === 'string' &&
        party.id.trim() !== ''
    );
}

