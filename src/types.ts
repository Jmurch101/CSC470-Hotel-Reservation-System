export type ReservationType = 'Prepaid' | 'Incentive' | 'Conventional' | 'SixtyDay';

export type ReservationAction =
    | 'add'
    | 'update'
    | 'cancel'
    | 'checkIn'
    | 'checkOut'
    | 'adminAssessment';

export interface UserAccount {
    id: string;
    displayName: string;
    password: string;
    fileExists: boolean;
    locked?: boolean;
    role: 'manager' | 'clerk' | 'auditor';
}

export interface AuthResult {
    ok: boolean;
    message?: string;
    user?: UserAccount;
}

export interface ActivityLogEntry {
    id: string;
    timestamp: string;
    actorId: string;
    actorName: string;
    action: string;
    outcome: 'success' | 'warning' | 'error';
    context?: Record<string, string | number | boolean>;
}

export interface BaseRateRecord {
    effectiveDate: string;
    rate: number;
    createdBy: string;
    createdOn: string;
    lastUpdatedBy?: string;
    lastUpdatedOn?: string;
}

export interface ReservationRecord {
    reservationId: string;
    confirmationCode: string;
    reservationType: ReservationType;
    numberOfDays: number;
    arrivalDate: string;
    departureDate: string;
    guestName: string;
    guestAddress: string;
    guestPhone: string;
    guestEmail: string;
    guestComments?: string;
    creditCardNumber?: string;
    creditCardExpiration?: string;
    creditCardType?: string;
    baseRate: number;
    totalAmountBilled: number;
    amountPaid: number;
    status: 'B' | 'I' | 'O' | 'X' | 'N';
    statusLabel: string;
    createdOn: string;
    createdBy: string;
    updatedOn?: string;
    updatedBy?: string;
}

export interface ValidationResult {
    ok: boolean;
    message?: string;
}

export type FieldValidator = (value: string, context?: unknown) => ValidationResult;


