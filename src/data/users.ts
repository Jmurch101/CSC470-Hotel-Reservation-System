import { UserAccount } from '../types';

export const USER_ACCOUNTS: Record<string, UserAccount> = {
    '1234567': {
        id: '1234567',
        displayName: 'Ophelia Manager',
        password: 'SecurePass!7',
        fileExists: true,
        role: 'manager',
    },
    '7654321': {
        id: '7654321',
        displayName: 'Harper Auditor',
        password: 'Audit2025',
        fileExists: false,
        role: 'auditor',
    },
    '5555555': {
        id: '5555555',
        displayName: 'Casey Clerk',
        password: 'FrontDesk#1',
        fileExists: true,
        role: 'clerk',
    },
};

export const USER_PASSWORD_LOOKUP: Record<string, string> = Object.fromEntries(
    Object.values(USER_ACCOUNTS)
        .filter(account => account.fileExists)
        .map(account => [account.id, account.password]),
);


