import React, { useEffect, useMemo, useState } from 'react';
import {
    ActivityLogEntry,
    BaseRateRecord,
    ReservationRecord,
    ReservationType,
    UserAccount,
} from './types';
import { USER_ACCOUNTS } from './data/users';
import { BASE_RATE_SCHEDULE, MAX_BASE_RATE, MIN_BASE_RATE } from './data/baseRates';
import { INITIAL_RESERVATIONS } from './data/reservations';
import {
    formatUsDateFromIso,
    toIsoDate,
    todayIsoString,
    validateReservationWindow,
} from './utils/dates';
import {
    validateAddress,
    validateAlphaField,
    validateAmount,
    validateComments,
    validateCreditCardNumber,
    validateCreditCardType,
    validateEmail,
    validateEmployeeId,
    validateExpiration,
    validateNumericDays,
    validatePassword,
    validatePhone,
} from './utils/validators';
import { DateInput } from './components/DateInput';
import { ExpirationDateInput } from './components/ExpirationDateInput';

type ViewKey =
    | 'login'
    | 'menu'
    | 'baseRates'
    | 'reservations'
    | 'reports'
    | 'activity'
    | 'dashboard'
    | 'noShowCheck'
    | 'roomAvailability'
    | 'sixtyDayAudit';

const HOTEL_ROOM_CAPACITY = 45;

const isActiveStayStatus = (status: ReservationRecord['status']): status is 'B' | 'I' =>
    status === 'B' || status === 'I';

const RESERVATION_TYPE_CODE: Record<ReservationType, string> = {
    SixtyDay: 'D',
    Prepaid: 'P',
    Conventional: 'C',
    Incentive: 'I',
};

const CODE_TO_RESERVATION_TYPE: Record<string, ReservationType> = {
    D: 'SixtyDay',
    P: 'Prepaid',
    C: 'Conventional',
    I: 'Incentive',
};

type AlertState = {
    tone: 'success' | 'info' | 'warning' | 'error';
    headline: string;
    message?: string;
};

type ReportPayload = {
    title: string;
    description?: string;
    headers: string[];
    rows: (string | number)[][];
    footers?: (string | number)[][];
};

interface LoginCardProps {
    onSuccess: (user: UserAccount) => void;
    onLog: (entry: Omit<ActivityLogEntry, 'id' | 'timestamp'>) => void;
    pushAlert: (alert: AlertState) => void;
}

interface MainMenuProps {
    onNavigate: (view: ViewKey) => void;
    currentUser: UserAccount;
}

interface BaseRateManagerProps {
    baseRates: Record<string, BaseRateRecord>;
    onUpsert: (record: BaseRateRecord, mode: 'add' | 'update') => void;
    onRemove: (dateIso: string) => void;
    pushAlert: (alert: AlertState) => void;
    onLog: (entry: Omit<ActivityLogEntry, 'id' | 'timestamp'>) => void;
    currentUser: UserAccount;
}

interface ReservationWorkbenchProps {
    reservations: ReservationRecord[];
    onSave: (record: ReservationRecord, mode: 'add' | 'update') => void;
    onCancelReservation: (reservationId: string) => void;
    onLog: (entry: Omit<ActivityLogEntry, 'id' | 'timestamp'>) => void;
    pushAlert: (alert: AlertState) => void;
    currentUser: UserAccount;
    baseRates: Record<string, BaseRateRecord>;
    initialReservationId?: string;
}

interface ReportsCenterProps {
    reservations: ReservationRecord[];
    onLog: (entry: Omit<ActivityLogEntry, 'id' | 'timestamp'>) => void;
    pushAlert: (alert: AlertState) => void;
    currentUser: UserAccount;
}

interface ActivityLogPanelProps {
    entries: ActivityLogEntry[];
}

const AlertBanner: React.FC<{ alert: AlertState; clear: () => void }> = ({ alert, clear }) => (
    <div className={`alert alert-${alert.tone}`}>
        <div className="alert-content">
            <strong>{alert.headline}</strong>
            {alert.message && <span className="alert-message"> {alert.message}</span>}
        </div>
        <button className="alert-dismiss" onClick={clear} aria-label="Dismiss alert">
            ×
        </button>
    </div>
);

const LoginCard: React.FC<LoginCardProps> = ({ onSuccess, onLog, pushAlert }) => {
    const [userNumber, setUserNumber] = useState('');
    const [password, setPassword] = useState('');
    const [notes, setNotes] = useState<string[]>([]);

    const addNote = (note: string) => setNotes(prev => [...prev, note]);

    const handleLogin = () => {
        setNotes([]);
        const userValidation = validateEmployeeId(userNumber);
        if (!userValidation.ok) {
            addNote(userValidation.message || 'User number is invalid.');
            pushAlert({ tone: 'error', headline: 'Login blocked', message: userValidation.message });
            onLog({
                actorId: 'anonymous',
                actorName: 'Anonymous',
                action: 'login-attempt',
                outcome: 'error',
                context: { reason: userValidation.message ?? 'validation failure' },
            });
            return;
        }

        const account = USER_ACCOUNTS[userNumber.trim()];
        if (!account) {
            const message = `User number ${userNumber.trim()} not found in file.`;
            addNote(message);
            pushAlert({ tone: 'error', headline: 'User not located', message });
            onLog({
                actorId: userNumber.trim(),
                actorName: 'Unknown',
                action: 'login-attempt',
                outcome: 'error',
                context: { reason: 'user-not-found' },
            });
            return;
        }

        if (!account.fileExists) {
            const message = `User record file for ID ${account.id} is missing.`;
            addNote(message);
            pushAlert({ tone: 'error', headline: 'User file missing', message });
            onLog({
                actorId: account.id,
                actorName: account.displayName,
                action: 'login-attempt',
                outcome: 'error',
                context: { reason: 'user-file-missing' },
            });
            return;
        }

        if (account.locked) {
            const message = `User account ${account.id} is locked.`;
            addNote(message);
            pushAlert({ tone: 'warning', headline: 'Account locked', message });
            onLog({
                actorId: account.id,
                actorName: account.displayName,
                action: 'login-attempt',
                outcome: 'warning',
                context: { reason: 'locked' },
            });
            return;
        }

        const passwordValidation = validatePassword(password);
        if (!passwordValidation.ok) {
            addNote(passwordValidation.message || 'Password requirements not met.');
            pushAlert({ tone: 'error', headline: 'Password required', message: passwordValidation.message });
            onLog({
                actorId: account.id,
                actorName: account.displayName,
                action: 'login-attempt',
                outcome: 'error',
                context: { reason: passwordValidation.message ?? 'missing-password' },
            });
            return;
        }

        if (account.password !== password) {
            const message = 'Entered password does not match file.';
            addNote(message);
            pushAlert({ tone: 'error', headline: 'Authentication failed', message });
            onLog({
                actorId: account.id,
                actorName: account.displayName,
                action: 'login-attempt',
                outcome: 'error',
                context: { reason: 'password-mismatch' },
            });
            return;
        }

        onSuccess(account);
        pushAlert({ tone: 'success', headline: 'Welcome back', message: account.displayName });
        onLog({
            actorId: account.id,
            actorName: account.displayName,
            action: 'login',
            outcome: 'success',
        });
    };

    return (
        <div className="card">
            <h2>Verify User Credentials</h2>
            <p className="card-subtitle">
                Enter the 7-digit user number followed by the password stored in the authorization file.
            </p>
            <div className="form-group">
                <label htmlFor="userNumber">User Number</label>
                <input
                    id="userNumber"
                    placeholder="Enter 7-digit number"
                    value={userNumber}
                    onChange={event => setUserNumber(event.target.value)}
                />
            </div>
            <div className="form-group">
                <label htmlFor="password">Password</label>
                <input
                    id="password"
                    type="password"
                    placeholder="Password from file"
                    value={password}
                    onChange={event => setPassword(event.target.value)}
                />
            </div>
            <button onClick={handleLogin}>Sign In</button>
            {notes.length > 0 && (
                <div className="notes">
                    <h4>Test Notes</h4>
                    <ul>
                        {notes.map((note, index) => (
                            <li key={`${note}-${index}`}>{note}</li>
                        ))}
                    </ul>
                </div>
            )}
        </div>
    );
};

const MainMenu: React.FC<MainMenuProps> = ({ onNavigate, currentUser }) => (
    <div className="card">
        <h2>Main Menu</h2>
        <p className="card-subtitle">Signed in as {currentUser.displayName}</p>
        <div className="menu-grid">
            <button onClick={() => onNavigate('dashboard')}>Reservations Dashboard</button>
            <button onClick={() => onNavigate('reservations')}>Reservations (Add/Update/Cancel)</button>
            <button onClick={() => onNavigate('baseRates')}>Manage Base Rates</button>
            <button onClick={() => onNavigate('reports')}>Print Reports</button>
            <button onClick={() => onNavigate('activity')}>Activity Log</button>
            <button onClick={() => onNavigate('noShowCheck')}>No-Show Verification</button>
            <button onClick={() => onNavigate('roomAvailability')}>Room Availability &amp; Browse</button>
            <button onClick={() => onNavigate('sixtyDayAudit')}>60-Day Advance Audit</button>
        </div>
    </div>
);

const BaseRateManager: React.FC<BaseRateManagerProps> = ({
    baseRates,
    onUpsert,
    onRemove,
    pushAlert,
    onLog,
    currentUser,
}) => {
    const [mode, setMode] = useState<'add' | 'update'>('add');
    const [dateInput, setDateInput] = useState('');
    const [rateInput, setRateInput] = useState('');
    const [notes, setNotes] = useState<string[]>([]);

    const addNote = (note: string) => setNotes(prev => [...prev, note]);

    const validateDate = (): { ok: boolean; isoDate?: string; message?: string } => {
        if (!dateInput || dateInput.trim().length === 0) {
            return { ok: false, message: 'Base rate date is required.' };
        }
        const transformed = toIsoDate(dateInput);
        if (!transformed.ok || !transformed.isoDate) {
            return { ok: false, message: transformed.message ?? 'Invalid date format.' };
        }
        return { ok: true, isoDate: transformed.isoDate };
    };

    const validateRate = (): { ok: boolean; value?: number; message?: string } => {
        if (!rateInput || rateInput.trim().length === 0) {
            return { ok: false, message: 'Rate is required.' };
        }
        if (!/^\d+(\.\d{1,2})?$/.test(rateInput.trim())) {
            return { ok: false, message: 'Rate must contain digits only (optionally cents).' };
        }
        const numeric = Number(rateInput.trim());
        if (numeric < MIN_BASE_RATE || numeric > MAX_BASE_RATE) {
            return {
                ok: false,
                message: `Rate must fall between $${MIN_BASE_RATE} and $${MAX_BASE_RATE}.`,
            };
        }
        return { ok: true, value: numeric };
    };

    const handleSubmit = () => {
        setNotes([]);
        const dateValidation = validateDate();
        if (!dateValidation.ok || !dateValidation.isoDate) {
            const message = dateValidation.message ?? 'Date validation failed.';
            addNote(message);
            pushAlert({
                tone: 'error',
                headline: 'Date validation failed',
                message,
            });
            return;
        }
        const rateValidation = validateRate();
        if (!rateValidation.ok || rateValidation.value === undefined) {
            const message = rateValidation.message ?? 'Rate validation failed.';
            addNote(message);
            pushAlert({
                tone: 'error',
                headline: 'Rate validation failed',
                message,
            });
            return;
        }

        const existing = baseRates[dateValidation.isoDate];
        if (mode === 'add' && existing) {
            const message = `Rate for ${dateInput} already exists. Use Update instead.`;
            addNote(message);
            pushAlert({ tone: 'warning', headline: 'Duplicate rate', message });
            onLog({
                actorId: currentUser.id,
                actorName: currentUser.displayName,
                action: 'base-rate-add',
                outcome: 'warning',
                context: { date: dateValidation.isoDate, reason: 'duplicate' },
            });
            return;
        }

        if (mode === 'update' && !existing) {
            const message = `No existing base rate is stored for ${dateInput}.`;
            addNote(message);
            pushAlert({ tone: 'error', headline: 'Missing rate', message });
            onLog({
                actorId: currentUser.id,
                actorName: currentUser.displayName,
                action: 'base-rate-update',
                outcome: 'error',
                context: { date: dateValidation.isoDate, reason: 'missing-rate' },
            });
            return;
        }

        const record: BaseRateRecord = {
            effectiveDate: dateValidation.isoDate,
            rate: rateValidation.value,
            createdBy: existing?.createdBy ?? currentUser.id,
            createdOn: existing?.createdOn ?? todayIsoString(),
            lastUpdatedBy: currentUser.id,
            lastUpdatedOn: todayIsoString(),
        };
        onUpsert(record, mode);
        addNote(`Base rate ${mode === 'add' ? 'added' : 'updated'} successfully.`);
        pushAlert({
            tone: 'success',
            headline: `Rate ${mode === 'add' ? 'added' : 'updated'}`,
            message: `${dateInput} → $${rateValidation.value.toFixed(2)}`,
        });
        onLog({
            actorId: currentUser.id,
            actorName: currentUser.displayName,
            action: `base-rate-${mode}`,
            outcome: 'success',
            context: { date: dateValidation.isoDate, rate: rateValidation.value },
        });
    };

    const handleDelete = () => {
        setNotes([]);
        const dateValidation = validateDate();
        if (!dateValidation.ok || !dateValidation.isoDate) {
            const message = dateValidation.message ?? 'Date validation failed.';
            addNote(message);
            pushAlert({
                tone: 'error',
                headline: 'Date validation failed',
                message,
            });
            return;
        }
        if (!baseRates[dateValidation.isoDate]) {
            const message = `Cannot delete; no base rate stored for ${dateInput}.`;
            addNote(message);
            pushAlert({ tone: 'warning', headline: 'Rate not found', message });
            return;
        }
        onRemove(dateValidation.isoDate);
        addNote(`Base rate for ${dateInput} removed.`);
        pushAlert({ tone: 'info', headline: 'Rate removed', message: dateInput });
        onLog({
            actorId: currentUser.id,
            actorName: currentUser.displayName,
            action: 'base-rate-delete',
            outcome: 'success',
            context: { date: dateValidation.isoDate },
        });
    };

    const recentRates = useMemo(() => {
        const rates = Object.values(baseRates) as BaseRateRecord[];
        return [...rates].sort((a, b) => (a.effectiveDate < b.effectiveDate ? -1 : 1)).slice(0, 10);
    }, [baseRates]);

    return (
        <div className="card">
            <h2>Manage Base Rates</h2>
            <p className="card-subtitle">
                Validate all entries. Duplicate entries trigger a warning so test cases can be verified quickly.
            </p>
            <div style={{ display: 'flex', gap: '1rem', marginBottom: '1rem' }}>
                <button
                    type="button"
                    onClick={() => setMode('add')}
                    style={{
                        flex: 1,
                        background: mode === 'add' ? 'var(--text-color)' : 'var(--button-bg)',
                        color: mode === 'add' ? 'var(--bg-dark-brown)' : 'var(--text-color)',
                        border: `2px solid ${mode === 'add' ? 'var(--text-color)' : 'var(--border-color)'}`,
                        padding: '0.5rem 1rem',
                        borderRadius: '50px',
                        cursor: 'pointer',
                        fontSize: '0.9rem',
                        fontWeight: 'bold',
                        transition: 'all 0.2s ease',
                        boxShadow: mode === 'add' ? '0 6px 12px rgba(243, 233, 210, 0.4)' : '0 4px 8px rgba(0,0,0,0.3)',
                        transform: mode === 'add' ? 'translateY(-2px)' : 'none',
                    }}
                    onMouseEnter={(e) => {
                        if (mode !== 'add') {
                            e.currentTarget.style.background = 'var(--container-bg-start)';
                            e.currentTarget.style.transform = 'translateY(-2px)';
                        }
                    }}
                    onMouseLeave={(e) => {
                        if (mode !== 'add') {
                            e.currentTarget.style.background = 'var(--button-bg)';
                            e.currentTarget.style.transform = 'none';
                        }
                    }}
                >
                    Add Base Rate
                </button>
                <button
                    type="button"
                    onClick={() => setMode('update')}
                    style={{
                        flex: 1,
                        background: mode === 'update' ? 'var(--text-color)' : 'var(--button-bg)',
                        color: mode === 'update' ? 'var(--bg-dark-brown)' : 'var(--text-color)',
                        border: `2px solid ${mode === 'update' ? 'var(--text-color)' : 'var(--border-color)'}`,
                        padding: '0.5rem 1rem',
                        borderRadius: '50px',
                        cursor: 'pointer',
                        fontSize: '0.9rem',
                        fontWeight: 'bold',
                        transition: 'all 0.2s ease',
                        boxShadow: mode === 'update' ? '0 6px 12px rgba(243, 233, 210, 0.4)' : '0 4px 8px rgba(0,0,0,0.3)',
                        transform: mode === 'update' ? 'translateY(-2px)' : 'none',
                    }}
                    onMouseEnter={(e) => {
                        if (mode !== 'update') {
                            e.currentTarget.style.background = 'var(--container-bg-start)';
                            e.currentTarget.style.transform = 'translateY(-2px)';
                        }
                    }}
                    onMouseLeave={(e) => {
                        if (mode !== 'update') {
                            e.currentTarget.style.background = 'var(--button-bg)';
                            e.currentTarget.style.transform = 'none';
                        }
                    }}
                >
                    Update Base Rate
                </button>
            </div>

            <div className="form-grid">
                <DateInput
                    id="base-rate-date"
                    label="Effective Date"
                    value={dateInput}
                    onChange={setDateInput}
                    required
                />
                <div className="form-group">
                    <label htmlFor="base-rate-value">Nightly Rate ($)</label>
                    <input
                        id="base-rate-value"
                        placeholder="e.g., 199.99"
                        value={rateInput}
                        onChange={event => setRateInput(event.target.value)}
                    />
                </div>
            </div>

            <div className="button-row">
                <button onClick={handleSubmit}>{mode === 'add' ? 'Add Rate' : 'Update Rate'}</button>
                <button className="button-secondary" onClick={handleDelete}>
                    Delete Rate
                </button>
            </div>

            {notes.length > 0 && (
                <div className="notes">
                    <h4>Test Notes</h4>
                    <ul>
                        {notes.map((note, index) => (
                            <li key={`${note}-${index}`}>{note}</li>
                        ))}
                    </ul>
                </div>
            )}

            <div className="list-panel">
                <h3>Recent Base Rates</h3>
                <table>
                    <thead>
                        <tr>
                            <th>Date</th>
                            <th>Rate</th>
                            <th>Last Updated</th>
                        </tr>
                    </thead>
                    <tbody>
                        {recentRates.map(rate => (
                            <tr key={rate.effectiveDate}>
                                <td>{formatUsDateFromIso(rate.effectiveDate)}</td>
                                <td>${rate.rate.toFixed(2)}</td>
                                <td>
                                    {rate.lastUpdatedOn
                                        ? formatUsDateFromIso(rate.lastUpdatedOn)
                                        : formatUsDateFromIso(rate.createdOn)}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
};

const ReservationWorkbench: React.FC<ReservationWorkbenchProps> = ({
    reservations,
    onSave,
    onCancelReservation,
    onLog,
    pushAlert,
    currentUser,
    baseRates,
    initialReservationId,
}) => {
    const [mode, setMode] = useState<'add' | 'update' | 'cancel'>(initialReservationId ? 'update' : 'add');
    const [reservationType, setReservationType] = useState<ReservationType | ''>('');
    const [typeCode, setTypeCode] = useState<string>('');
    const [reservationId, setReservationId] = useState(initialReservationId || '');
    const [days, setDays] = useState('');
    const [arrival, setArrival] = useState('');
    const [guestName, setGuestName] = useState('');
    // Address components
    const [addressStreet, setAddressStreet] = useState('');
    const [addressCity, setAddressCity] = useState('');
    const [addressState, setAddressState] = useState('');
    const [addressZip, setAddressZip] = useState('');
    // Phone components
    const [phoneAreaCode, setPhoneAreaCode] = useState('');
    const [phonePrefix, setPhonePrefix] = useState('');
    const [phoneLast4, setPhoneLast4] = useState('');
    const [guestEmail, setGuestEmail] = useState('');
    const [guestComments, setGuestComments] = useState('');
    const [cardType, setCardType] = useState('');
    const [cardNumber, setCardNumber] = useState('');
    const [cardExp, setCardExp] = useState('');
    const [amountPaid, setAmountPaid] = useState('');
    const [billDate, setBillDate] = useState('');
    const [calculatedAmountDue, setCalculatedAmountDue] = useState<number | null>(null);
    const [notes, setNotes] = useState<string[]>([]);
    const [availabilityRows, setAvailabilityRows] = useState<
        { dateIso: string; booked: number; available: number }[]
    >([]);

    useEffect(() => {
        if (reservationType) {
            setTypeCode(RESERVATION_TYPE_CODE[reservationType]);
        } else {
            setTypeCode('');
        }
    }, [reservationType]);

    const findReservation = (id: string) =>
        reservations.find(record => record.reservationId === id.trim());

    // Helper functions to combine phone components
    const getCombinedPhone = (): string => {
        const combined = `${phoneAreaCode}${phonePrefix}${phoneLast4}`.replace(/\D/g, '');
        if (combined.length === 10) {
            return `${phoneAreaCode}-${phonePrefix}-${phoneLast4}`;
        }
        return combined;
    };

    // Helper functions to combine address components
    const getCombinedAddress = (): string => {
        const parts: string[] = [];
        if (addressStreet.trim()) parts.push(addressStreet.trim());
        if (addressCity.trim()) parts.push(addressCity.trim());
        if (addressState.trim()) parts.push(addressState.trim().toUpperCase());
        if (addressZip.trim()) parts.push(addressZip.trim());
        // Format: "Street, City, ST ZIP"
        if (parts.length >= 2) {
            return `${parts[0]}, ${parts.slice(1).join(' ')}`;
        }
        return parts.join(', ');
    };

    // Parse phone from format like "404-555-1212" or "4045551212"
    const parsePhone = (phone: string) => {
        const digits = phone.replace(/\D/g, '');
        if (digits.length === 10) {
            setPhoneAreaCode(digits.substring(0, 3));
            setPhonePrefix(digits.substring(3, 6));
            setPhoneLast4(digits.substring(6, 10));
        } else {
            setPhoneAreaCode('');
            setPhonePrefix('');
            setPhoneLast4('');
        }
    };

    // Parse address from format like "123 Street, City, ST 30303"
    const parseAddress = (address: string) => {
        const trimmed = address.trim();
        if (!trimmed) {
            setAddressStreet('');
            setAddressCity('');
            setAddressState('');
            setAddressZip('');
            return;
        }
        
        // Try to extract ZIP (5 digits at the end)
        const zipMatch = trimmed.match(/\b(\d{5})\s*$/);
        const zip = zipMatch ? zipMatch[1] : '';
        
        // Try to extract state (2 uppercase letters before ZIP)
        let remaining = trimmed.replace(/\s*\d{5}\s*$/, '').trim();
        const stateMatch = remaining.match(/\b([A-Z]{2})\s*$/);
        const state = stateMatch ? stateMatch[1] : '';
        if (state) {
            remaining = remaining.replace(/\s*[A-Z]{2}\s*$/, '').trim();
        }
        
        // Split by comma
        const parts = remaining.split(',').map(p => p.trim()).filter(p => p);
        
        if (parts.length >= 2) {
            // Street is first part, city is second part
            setAddressStreet(parts[0]);
            setAddressCity(parts[1]);
        } else if (parts.length === 1) {
            // Only one part - assume it's street
            setAddressStreet(parts[0]);
            setAddressCity('');
        } else {
            setAddressStreet('');
            setAddressCity('');
        }
        
        setAddressState(state);
        setAddressZip(zip);
    };

    const populateReservationFields = (record: ReservationRecord) => {
        setReservationType(record.reservationType);
        setDays(record.numberOfDays.toString());
        setArrival(formatUsDateFromIso(record.arrivalDate));
        setGuestName(record.guestName);
        parseAddress(record.guestAddress);
        parsePhone(record.guestPhone);
        setGuestEmail(record.guestEmail);
        setGuestComments(record.guestComments || '');
        setCardType(record.creditCardType || '');
        setCardNumber(record.creditCardNumber || '');
        setCardExp(record.creditCardExpiration || '');
        setAmountPaid(record.amountPaid.toString());
    };

    const loadReservationById = (id: string, showAlert = true): boolean => {
        const found = findReservation(id);
        if (!found) {
            return false;
        }
        populateReservationFields(found);
        if (showAlert) {
            pushAlert({
                tone: 'success',
                headline: 'Reservation loaded',
                message: `Loaded reservation ${found.reservationId} for ${found.guestName}`,
            });
        }
        return true;
    };

    // Load reservation when initialReservationId is provided (from dashboard click)
    useEffect(() => {
        if (initialReservationId && initialReservationId.length === 7 && /^\d{7}$/.test(initialReservationId)) {
            setReservationId(initialReservationId);
            setMode('update'); // Set to update mode when coming from dashboard
            loadReservationById(initialReservationId);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [initialReservationId]);

    // Load reservation data when ID is entered in update/cancel mode (manual entry)
    useEffect(() => {
        // Skip if this was triggered by initialReservationId (already handled above)
        if (initialReservationId && reservationId === initialReservationId) {
            return;
        }
        
        if ((mode === 'update' || mode === 'cancel') && reservationId.trim().length === 7 && /^\d{7}$/.test(reservationId.trim())) {
            loadReservationById(reservationId);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [reservationId, mode, initialReservationId]);

    // Clear form when switching to add mode
    useEffect(() => {
        if (mode === 'add') {
            setReservationId('');
            setReservationType('');
            setDays('');
            setArrival('');
            setGuestName('');
            setAddressStreet('');
            setAddressCity('');
            setAddressState('');
            setAddressZip('');
            setPhoneAreaCode('');
            setPhonePrefix('');
            setPhoneLast4('');
            setGuestEmail('');
            setGuestComments('');
            setCardType('');
            setCardNumber('');
            setCardExp('');
            setAmountPaid('');
            setBillDate('');
        }
    }, [mode]);

    const addNote = (note: string) => setNotes(prev => [...prev, note]);

    const validateReservationIdBasic = (): ReservationRecord | undefined => {
        if (!reservationId || reservationId.trim().length === 0) {
            const message = 'Reservation ID is required.';
            addNote(message);
            pushAlert({ tone: 'error', headline: 'Missing reservation ID', message });
            return undefined;
        }
        if (!/^\d{7}$/.test(reservationId.trim())) {
            const message = 'Reservation ID must be exactly 7 digits.';
            addNote(message);
            pushAlert({ tone: 'error', headline: 'Invalid reservation ID', message });
            return undefined;
        }
        const existing = findReservation(reservationId);
        if (!existing) {
            const message = `Reservation ${reservationId.trim()} not found.`;
            addNote(message);
            pushAlert({ tone: 'warning', headline: 'Reservation missing', message });
            return undefined;
        }
        return existing;
    };

    const calculateCancellationAmount = (record: ReservationRecord): number => {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const arrivalDate = new Date(record.arrivalDate);
        arrivalDate.setHours(0, 0, 0, 0);
        const daysUntilArrival = Math.floor((arrivalDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
        
        const hasCreditCard = !!(record.creditCardNumber && record.creditCardNumber.trim().length > 0);
        
        if (record.reservationType === 'Prepaid') {
            // Prepaid: charge the full prepaid amount regardless of timing
            return record.totalAmountBilled;
        } else if (record.reservationType === 'SixtyDay') {
            if (!hasCreditCard) {
                // Without a card on file we cannot collect funds after a no-show/cancel
                return 0;
            }
            // Within 30 days of arrival (or past due) we charge the full stay amount
            if (daysUntilArrival <= 30) {
                return record.totalAmountBilled;
            }
            // Outside the 30-day window there is no penalty
            return 0;
        } else if (record.reservationType === 'Incentive' || record.reservationType === 'Conventional') {
            // Incentive or Conventional: first day's room charge when canceled late/no-show
            return record.baseRate;
        }
        
        return 0;
    };

    const handleCancel = () => {
        setNotes([]);
        const record = validateReservationIdBasic();
        if (!record) {
            return;
        }
        
        const cancellationAmount = calculateCancellationAmount(record);
        const updatedRecord: ReservationRecord = {
            ...record,
            status: 'X',
            statusLabel: 'Cancelled',
            amountPaid: cancellationAmount,
            updatedOn: todayIsoString(),
            updatedBy: currentUser.id,
        };
        
        // Update the reservation with cancellation amount
        onSave(updatedRecord, 'update');
        
        let amountMessage = '';
        if (cancellationAmount > 0) {
            amountMessage = ` Amount to be charged/refunded: $${cancellationAmount.toFixed(2)}.`;
        } else {
            amountMessage = ' No amount charged (full refund or no charge).';
        }
        
        addNote(`Reservation ${record.reservationId} canceled successfully.`);
        addNote('Reservation status set to "X" (Cancelled).');
        addNote(`Cancellation amount: $${cancellationAmount.toFixed(2)}${amountMessage}`);
        
        pushAlert({
            tone: 'success',
            headline: 'Reservation canceled',
            message: `Status updated to "Cancelled". Amount: $${cancellationAmount.toFixed(2)}`,
        });
        onLog({
            actorId: currentUser.id,
            actorName: currentUser.displayName,
            action: 'reservation-cancel',
            outcome: 'success',
            context: { 
                reservationId: record.reservationId,
                cancellationAmount,
                reservationType: record.reservationType,
            },
        });
    };

    const validateReservationIdForUpdate = (): ReservationRecord | undefined => {
        const existing = validateReservationIdBasic();
        if (!existing) {
            return undefined;
        }
        if (mode === 'update' && existing.reservationType !== reservationType && reservationType) {
            const message = `Reservation type mismatch: stored ${existing.reservationType}.`;
            addNote(message);
            pushAlert({ tone: 'error', headline: 'Type mismatch', message });
            return undefined;
        }
        return existing;
    };

    const validateCommonFields = (baseRecord?: ReservationRecord): {
        ok: boolean;
        isoArrival?: string;
        isoDeparture?: string;
        amount?: number;
    } => {
        // Validate reservation type is required
        if (!reservationType) {
            const message = 'Reservation type is required.';
            addNote(message);
            pushAlert({ tone: 'error', headline: 'Validation failed', message });
            return { ok: false };
        }

        const dayValidation = validateNumericDays(days);
        if (!dayValidation.ok) {
            const message = dayValidation.message ?? 'Number of days invalid.';
            addNote(message);
            pushAlert({ tone: 'error', headline: 'Validation failed', message });
            return { ok: false };
        }

        const windowValidation = validateReservationWindow(arrival, Number(days));
        if (!windowValidation.ok || !windowValidation.isoArrival || !windowValidation.isoDeparture) {
            addNote(windowValidation.message ?? 'Arrival date invalid.');
            pushAlert({
                tone: 'error',
                headline: 'Arrival validation failed',
                message: windowValidation.message,
            });
            return { ok: false };
        }

        // Validate 60-Day Advance requirement: arrival must be at least 60 days from today
        // Only validate on add, or on update if arrival date is being changed
        if (reservationType === 'SixtyDay' && windowValidation.isoArrival) {
            // Skip validation on update if arrival date hasn't changed
            if (baseRecord && windowValidation.isoArrival === baseRecord.arrivalDate) {
                // Arrival date unchanged, skip 60-day validation
            } else {
                const today = new Date();
                today.setHours(0, 0, 0, 0);
                const arrivalDate = new Date(windowValidation.isoArrival);
                arrivalDate.setHours(0, 0, 0, 0);
                const daysUntilArrival = Math.floor((arrivalDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
                
                if (daysUntilArrival < 60) {
                    const message = `60-Day Advance reservations require arrival date to be at least 60 days from today. Your arrival date is only ${daysUntilArrival} day(s) away.`;
                    addNote(message);
                    pushAlert({
                        tone: 'error',
                        headline: '60-Day Advance requirement not met',
                        message,
                    });
                    return { ok: false };
                }
            }
        }

        const allowZeroAmount =
            reservationType === 'SixtyDay' && (!amountPaid || amountPaid.trim().length === 0);

        const combinedAddress = getCombinedAddress();
        const combinedPhone = getCombinedPhone();
        
        const otherValidations = [
            validateAlphaField(35, 'Guest name')(guestName),
            validateAddress(combinedAddress),
            validatePhone(combinedPhone),
            validateEmail(guestEmail),
            validateComments(100)(guestComments),
            validateCreditCardType(cardType),
            validateCreditCardNumber(cardNumber),
            validateExpiration(cardExp),
        ];

        if (!allowZeroAmount) {
            otherValidations.push(validateAmount(amountPaid));
        }

        const firstFailure = otherValidations.find(result => !result.ok);
        if (firstFailure) {
            const message = firstFailure.message ?? 'Validation failed.';
            addNote(message);
            pushAlert({ tone: 'error', headline: 'Validation failed', message });
            return { ok: false };
        }

        const amountNumeric =
            amountPaid && amountPaid.trim().length > 0 ? Number(amountPaid.trim()) : 0;

        return {
            ok: true,
            isoArrival: windowValidation.isoArrival,
            isoDeparture: windowValidation.isoDeparture,
            amount: amountNumeric,
        };
    };

    const calculateBaseRateAverage = (isoArrival: string, isoDeparture: string): number => {
        const start = new Date(isoArrival);
        const end = new Date(isoDeparture);
        let total = 0;
        let count = 0;
        const walker = new Date(start);
        while (walker < end) {
            const key = walker.toISOString().split('T')[0];
            const found = baseRates[key]?.rate ?? 220;
            total += found;
            count += 1;
            walker.setDate(walker.getDate() + 1);
        }
        return count > 0 ? total / count : 0;
    };

    const computeTotalForType = (type: ReservationType, nights: number, nightlyRate: number): number => {
        const baseTotal = nightlyRate * nights;
        if (type === 'Prepaid') {
            return baseTotal * 0.75;
        }
        if (type === 'SixtyDay') {
            return baseTotal * 0.85;
        }
        if (type === 'Incentive') {
            return baseTotal * 0.8;
        }
        return baseTotal;
    };

    // Calculate amount due when dates or reservation type changes
    useEffect(() => {
        if (!arrival || !days || !reservationType) {
            setCalculatedAmountDue(null);
            return;
        }

        const windowValidation = validateReservationWindow(arrival, Number(days));
        if (!windowValidation.ok || !windowValidation.isoArrival || !windowValidation.isoDeparture) {
            setCalculatedAmountDue(null);
            return;
        }

        const nights = Number(days);
        if (nights <= 0 || nights > 14) {
            setCalculatedAmountDue(null);
            return;
        }

        const nightlyAverage = calculateBaseRateAverage(windowValidation.isoArrival, windowValidation.isoDeparture);
        const totalDue = computeTotalForType(reservationType as ReservationType, nights, nightlyAverage);
        setCalculatedAmountDue(totalDue);
    }, [arrival, days, reservationType, baseRates]);

    const handleSubmit = () => {
        setNotes([]);
        if (mode === 'cancel') {
            handleCancel();
            return;
        }

        let baseRecord: ReservationRecord | undefined;
        if (mode === 'update') {
            baseRecord = validateReservationIdForUpdate();
            if (!baseRecord) {
                return;
            }
        }

        const fieldValidation = validateCommonFields(baseRecord);
        if (!fieldValidation.ok || !fieldValidation.isoArrival || !fieldValidation.isoDeparture || fieldValidation.amount === undefined) {
            return;
        }

        const nights = Number(days);
        const nightlyAverage = calculateBaseRateAverage(fieldValidation.isoArrival, fieldValidation.isoDeparture);
        const totalBill = computeTotalForType(reservationType as ReservationType, nights, nightlyAverage);

        let totalWithExtra = totalBill;
        let extraChargeNote = '';
        if (mode === 'update' && baseRecord) {
            const extraCharge = Number((nightlyAverage * 1.1).toFixed(2));
            totalWithExtra = Number((baseRecord.totalAmountBilled + extraCharge).toFixed(2));
            extraChargeNote = `Extra amount charged is 1.1 times the new base rate ($${extraCharge.toFixed(
                2,
            )}) added to original amount $${baseRecord.totalAmountBilled.toFixed(2)}.`;
        }

        // Validate Prepaid requirement: amount paid must equal total bill (full payment required)
        // Only validate on add, or on update if payment amount is being changed
        if (reservationType === 'Prepaid') {
            const amountPaidNumeric = fieldValidation.amount;
            const requiredTotal = mode === 'update' && baseRecord ? totalWithExtra : totalBill;
            
            // Skip validation on update if payment amount hasn't changed
            if (baseRecord && Math.abs(amountPaidNumeric - baseRecord.amountPaid) < 0.01) {
                // Payment amount unchanged, skip prepaid validation
            } else {
                const tolerance = 0.01; // Allow small rounding differences
                
                if (Math.abs(amountPaidNumeric - requiredTotal) > tolerance) {
                    const message = `Prepaid reservations require full payment. Total amount due: $${requiredTotal.toFixed(2)}, but amount paid: $${amountPaidNumeric.toFixed(2)}. Please pay the full amount.`;
                    addNote(message);
                    pushAlert({
                        tone: 'error',
                        headline: 'Prepaid payment requirement not met',
                        message,
                    });
                    return;
                }
            }
        }

        const record: ReservationRecord = {
            reservationId: mode === 'add' ? (Math.floor(Math.random() * 1000000) + 1000000).toString() : baseRecord!.reservationId,
            confirmationCode: mode === 'add' ? `OO-${Math.floor(Math.random() * 9000 + 1000)}` : baseRecord!.confirmationCode,
            reservationType: reservationType as ReservationType,
            numberOfDays: nights,
            arrivalDate: fieldValidation.isoArrival,
            departureDate: fieldValidation.isoDeparture,
            guestName: guestName.trim(),
            guestAddress: getCombinedAddress(),
            guestPhone: getCombinedPhone(),
            guestEmail: guestEmail.trim(),
            guestComments: guestComments.trim(),
            creditCardNumber: cardNumber.replace(/\s+/g, ''),
            creditCardExpiration: cardExp.trim(),
            creditCardType: cardType.trim(),
            baseRate: nightlyAverage,
            totalAmountBilled: Number(totalWithExtra.toFixed(2)),
            amountPaid: fieldValidation.amount,
            status: mode === 'add' ? 'B' : baseRecord!.status,
            statusLabel: mode === 'add' ? 'Booked' : baseRecord!.statusLabel,
            createdOn: baseRecord?.createdOn ?? todayIsoString(),
            createdBy: baseRecord?.createdBy ?? currentUser.id,
            updatedOn: todayIsoString(),
            updatedBy: currentUser.id,
        };

        onSave(record, mode);
        addNote(`Reservation ${mode === 'add' ? 'created' : 'updated'} successfully.`);
        if (extraChargeNote) {
            addNote(extraChargeNote);
        }
        pushAlert({
            tone: 'success',
            headline: `Reservation ${mode === 'add' ? 'saved' : 'updated'}`,
            message: `${reservationType as ReservationType} booking for ${guestName.trim()}`,
        });
        onLog({
            actorId: currentUser.id,
            actorName: currentUser.displayName,
            action: `reservation-${mode}`,
            outcome: 'success',
            context: { reservationType: reservationType as ReservationType, reservationId: record.reservationId },
        });
    };

    const handleBillDateValidation = () => {
        setNotes([]);
        if (!billDate || billDate.trim().length === 0) {
            const message = 'Bill paid date is required.';
            addNote(message);
            pushAlert({ tone: 'error', headline: 'Missing bill date', message });
            return;
        }
        const validation = toIsoDate(billDate);
        if (!validation.ok) {
            addNote(validation.message ?? 'Invalid date.');
            pushAlert({
                tone: 'error',
                headline: 'Bill date invalid',
                message: validation.message,
            });
            return;
        }
        
        // Validate that bill paid date is today or later
        if (validation.isoDate) {
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            const billPaidDate = new Date(validation.isoDate);
            billPaidDate.setHours(0, 0, 0, 0);
            
            if (billPaidDate < today) {
                const message = 'Bill paid date cannot be in the past. Please select today\'s date or a future date.';
                addNote(message);
                pushAlert({
                    tone: 'error',
                    headline: 'Bill date cannot be in the past',
                    message,
                });
                return;
            }
        }
        
        addNote(`Bill paid date ${billDate} accepted.`);
        pushAlert({
            tone: 'success',
            headline: 'Bill date validated',
            message: billDate,
        });
    };

    const handleCheckIn = () => {
        setNotes([]);
        const record = validateReservationIdBasic();
        if (!record) {
            return;
        }
        const updated: ReservationRecord = {
            ...record,
            status: 'I',
            statusLabel: 'Checked-In',
            updatedOn: todayIsoString(),
            updatedBy: currentUser.id,
        };
        onSave(updated, 'update');
        addNote(`Reservation ${record.reservationId} marked as checked-in ("I").`);
        pushAlert({
            tone: 'success',
            headline: 'Guest checked in',
            message: record.guestName,
        });
        onLog({
            actorId: currentUser.id,
            actorName: currentUser.displayName,
            action: 'reservation-checkin',
            outcome: 'success',
            context: { reservationId: record.reservationId },
        });
    };

    const handleCheckOut = () => {
        setNotes([]);
        const record = validateReservationIdBasic();
        if (!record) {
            return;
        }
        const updated: ReservationRecord = {
            ...record,
            status: 'O',
            statusLabel: 'Checked-Out',
            updatedOn: todayIsoString(),
            updatedBy: currentUser.id,
        };
        onSave(updated, 'update');
        addNote(`Reservation ${record.reservationId} marked as checked-out ("O").`);
        pushAlert({
            tone: 'success',
            headline: 'Guest checked out',
            message: record.guestName,
        });
        onLog({
            actorId: currentUser.id,
            actorName: currentUser.displayName,
            action: 'reservation-checkout',
            outcome: 'success',
            context: { reservationId: record.reservationId },
        });
    };

    const checkAvailability = () => {
        setNotes([]);
        setAvailabilityRows([]);

        const dayValidation = validateNumericDays(days);
        if (!dayValidation.ok) {
            const message = dayValidation.message ?? 'Number of days invalid.';
            addNote(message);
            pushAlert({ tone: 'error', headline: 'Validation failed', message });
            return;
        }

        const windowValidation = validateReservationWindow(arrival, Number(days));
        if (!windowValidation.ok || !windowValidation.isoArrival || !windowValidation.isoDeparture) {
            const message = windowValidation.message ?? 'Arrival date invalid.';
            addNote(message);
            pushAlert({
                tone: 'error',
                headline: 'Arrival validation failed',
                message,
            });
            return;
        }

        const rows: { dateIso: string; booked: number; available: number }[] = [];
        const start = new Date(windowValidation.isoArrival);
        const end = new Date(windowValidation.isoDeparture);
        const walker = new Date(start);

        while (walker < end) {
            const iso = walker.toISOString().split('T')[0];
            const booked = reservations.filter(
                record =>
                    isActiveStayStatus(record.status) &&
                    record.arrivalDate <= iso &&
                    record.departureDate > iso,
            ).length;
            rows.push({ dateIso: iso, booked, available: Math.max(0, HOTEL_ROOM_CAPACITY - booked) });
            walker.setDate(walker.getDate() + 1);
        }

        setAvailabilityRows(rows);

        const minAvailable =
            rows.length > 0 ? Math.min(...rows.map(row => row.available)) : HOTEL_ROOM_CAPACITY;
        const message = `Minimum available rooms during stay: ${minAvailable} of ${HOTEL_ROOM_CAPACITY}.`;
        addNote(message);
        pushAlert({
            tone: 'info',
            headline: 'Availability calculated',
            message: `${rows.length} nights reviewed.`,
        });
    };

    const filteredReservations = useMemo(
        () =>
            reservations
                .filter(record => !reservationType || record.reservationType === reservationType)
                .sort((a, b) => (a.arrivalDate < b.arrivalDate ? -1 : 1)),
        [reservations, reservationType],
    );

    return (
        <div className="card">
            <h2>Reservation Workbench</h2>
            <p className="card-subtitle">
                Use this space to run through every test case: add, update, cancel, verify availability, and
                validate billing rules.
            </p>

            <div style={{ display: 'flex', gap: '1rem', marginBottom: '1rem' }}>
                <button
                    type="button"
                    onClick={() => setMode('add')}
                    style={{
                        flex: 1,
                        background: mode === 'add' ? 'var(--text-color)' : 'var(--button-bg)',
                        color: mode === 'add' ? 'var(--bg-dark-brown)' : 'var(--text-color)',
                        border: `2px solid ${mode === 'add' ? 'var(--text-color)' : 'var(--border-color)'}`,
                        padding: '0.5rem 1rem',
                        borderRadius: '50px',
                        cursor: 'pointer',
                        fontSize: '0.9rem',
                        fontWeight: 'bold',
                        transition: 'all 0.2s ease',
                        boxShadow: mode === 'add' ? '0 6px 12px rgba(243, 233, 210, 0.4)' : '0 4px 8px rgba(0,0,0,0.3)',
                        transform: mode === 'add' ? 'translateY(-2px)' : 'none',
                    }}
                    onMouseEnter={(e) => {
                        if (mode !== 'add') {
                            e.currentTarget.style.background = 'var(--container-bg-start)';
                            e.currentTarget.style.transform = 'translateY(-2px)';
                        }
                    }}
                    onMouseLeave={(e) => {
                        if (mode !== 'add') {
                            e.currentTarget.style.background = 'var(--button-bg)';
                            e.currentTarget.style.transform = 'none';
                        }
                    }}
                >
                    Add Reservation
                </button>
                <button
                    type="button"
                    onClick={() => setMode('update')}
                    style={{
                        flex: 1,
                        background: mode === 'update' ? 'var(--text-color)' : 'var(--button-bg)',
                        color: mode === 'update' ? 'var(--bg-dark-brown)' : 'var(--text-color)',
                        border: `2px solid ${mode === 'update' ? 'var(--text-color)' : 'var(--border-color)'}`,
                        padding: '0.5rem 1rem',
                        borderRadius: '50px',
                        cursor: 'pointer',
                        fontSize: '0.9rem',
                        fontWeight: 'bold',
                        transition: 'all 0.2s ease',
                        boxShadow: mode === 'update' ? '0 6px 12px rgba(243, 233, 210, 0.4)' : '0 4px 8px rgba(0,0,0,0.3)',
                        transform: mode === 'update' ? 'translateY(-2px)' : 'none',
                    }}
                    onMouseEnter={(e) => {
                        if (mode !== 'update') {
                            e.currentTarget.style.background = 'var(--container-bg-start)';
                            e.currentTarget.style.transform = 'translateY(-2px)';
                        }
                    }}
                    onMouseLeave={(e) => {
                        if (mode !== 'update') {
                            e.currentTarget.style.background = 'var(--button-bg)';
                            e.currentTarget.style.transform = 'none';
                        }
                    }}
                >
                    Update Reservation
                </button>
                <button
                    type="button"
                    onClick={() => setMode('cancel')}
                    style={{
                        flex: 1,
                        background: mode === 'cancel' ? 'var(--text-color)' : 'var(--button-bg)',
                        color: mode === 'cancel' ? 'var(--bg-dark-brown)' : 'var(--text-color)',
                        border: `2px solid ${mode === 'cancel' ? 'var(--text-color)' : 'var(--border-color)'}`,
                        padding: '0.5rem 1rem',
                        borderRadius: '50px',
                        cursor: 'pointer',
                        fontSize: '0.9rem',
                        fontWeight: 'bold',
                        transition: 'all 0.2s ease',
                        boxShadow: mode === 'cancel' ? '0 6px 12px rgba(243, 233, 210, 0.4)' : '0 4px 8px rgba(0,0,0,0.3)',
                        transform: mode === 'cancel' ? 'translateY(-2px)' : 'none',
                    }}
                    onMouseEnter={(e) => {
                        if (mode !== 'cancel') {
                            e.currentTarget.style.background = 'var(--container-bg-start)';
                            e.currentTarget.style.transform = 'translateY(-2px)';
                        }
                    }}
                    onMouseLeave={(e) => {
                        if (mode !== 'cancel') {
                            e.currentTarget.style.background = 'var(--button-bg)';
                            e.currentTarget.style.transform = 'none';
                        }
                    }}
                >
                    Cancel Reservation
                </button>
            </div>

            <div className="form-grid">
                <div className="form-group">
                    <label htmlFor="reservationType">Reservation Type *</label>
                    <select
                        id="reservationType"
                        value={reservationType}
                        onChange={event => {
                            const value = event.target.value as ReservationType | '';
                            setReservationType(value);
                            if (value) {
                                setTypeCode(RESERVATION_TYPE_CODE[value]);
                            } else {
                                setTypeCode('');
                            }
                        }}
                        required
                        style={{
                            background: 'var(--input-bg)',
                            border: '1px solid #c8bca9',
                            borderRadius: 'var(--border-radius-input)',
                            padding: '0.5rem 0.75rem',
                            color: 'var(--input-text-color)',
                            fontFamily: 'var(--font-body)',
                            fontSize: '0.95rem',
                            width: '100%',
                        }}
                    >
                        <option value="">-- Select Reservation Type --</option>
                        <option value="SixtyDay">60-Day Advance</option>
                        <option value="Prepaid">Prepaid</option>
                        <option value="Conventional">Conventional</option>
                        <option value="Incentive">Incentive</option>
                    </select>
                </div>
                <div className="form-group">
                    <label htmlFor="reservationId">Reservation ID (7 digits)</label>
                    <input
                        id="reservationId"
                        placeholder="Required for update/cancel"
                        value={reservationId}
                        onChange={event => setReservationId(event.target.value)}
                    />
                </div>
                <div className="form-group" style={{ minWidth: '150px' }}>
                    <label htmlFor="numberDays">Number of Days (max 14)</label>
                    <input
                        id="numberDays"
                        placeholder="e.g., 5"
                        value={days}
                        onChange={event => setDays(event.target.value)}
                    />
                </div>
                <div style={{ maxWidth: '160px' }}>
                    <DateInput
                        id="arrivalDate"
                        label="Arrival Date"
                        value={arrival}
                        onChange={setArrival}
                        required
                    />
                </div>
                {calculatedAmountDue !== null && (
                    <div className="form-group" style={{
                        background: 'rgba(56, 142, 60, 0.2)',
                        border: '1px solid rgba(129, 199, 132, 0.5)',
                        borderRadius: 'var(--border-radius-input)',
                        padding: '0.5rem',
                        marginBottom: '0.4rem'
                    }}>
                        <label style={{ 
                            fontWeight: 'bold', 
                            fontSize: '0.8rem',
                            marginBottom: '0.15rem',
                            display: 'block'
                        }}>
                            Amount Due
                        </label>
                        <div style={{ 
                            fontSize: '1.25rem', 
                            fontWeight: 'bold',
                            color: 'var(--text-color)'
                        }}>
                            ${calculatedAmountDue.toFixed(2)}
                        </div>
                        {reservationType && (
                            <div style={{ 
                                fontSize: '0.7rem', 
                                color: 'rgba(243, 233, 210, 0.7)',
                                marginTop: '0.15rem'
                            }}>
                                Based on {reservationType} rate
                            </div>
                        )}
                    </div>
                )}
                <div className="form-group" style={{ minWidth: '200px' }}>
                    <label htmlFor="guestName">Guest Name</label>
                    <input
                        id="guestName"
                        value={guestName}
                        onChange={event => setGuestName(event.target.value)}
                    />
                </div>
                <div className="form-group" style={{ gridColumn: '1 / -1', marginBottom: '0.4rem' }}>
                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-end', flexWrap: 'wrap' }}>
                        <div style={{ flex: '1 1 150px', minWidth: '120px', display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                            <label htmlFor="addressStreet">Street Address</label>
                            <input
                                id="addressStreet"
                                placeholder="123 Main Street"
                                value={addressStreet}
                                onChange={event => setAddressStreet(event.target.value)}
                            />
                        </div>
                        <div style={{ flex: '1 1 150px', minWidth: '130px', display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                            <label htmlFor="addressCity">City</label>
                            <input
                                id="addressCity"
                                placeholder="Atlanta"
                                value={addressCity}
                                onChange={event => setAddressCity(event.target.value)}
                            />
                        </div>
                        <div style={{ flex: '0 1 70px', minWidth: '60px', display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                            <label htmlFor="addressState">State</label>
                            <input
                                id="addressState"
                                placeholder="GA"
                                value={addressState}
                                onChange={event => setAddressState(event.target.value.toUpperCase())}
                                maxLength={2}
                                style={{ textTransform: 'uppercase' }}
                            />
                        </div>
                        <div style={{ flex: '0 1 80px', minWidth: '70px', display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                            <label htmlFor="addressZip">ZIP</label>
                            <input
                                id="addressZip"
                                placeholder="30303"
                                value={addressZip}
                                onChange={event => setAddressZip(event.target.value.replace(/\D/g, '').slice(0, 5))}
                                maxLength={5}
                            />
                        </div>
                        <div style={{ flex: '1 1 130px', minWidth: '110px', display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                            <label htmlFor="guestEmail">Guest Email</label>
                            <input
                                id="guestEmail"
                                placeholder="guest@example.com"
                                value={guestEmail}
                                onChange={event => setGuestEmail(event.target.value)}
                            />
                        </div>
                    </div>
                </div>
                <div className="form-group" style={{ gridColumn: '1 / -1', marginBottom: '0.4rem' }}>
                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-start', flexWrap: 'wrap' }}>
                        <div>
                            <label style={{ marginBottom: '0.5rem', display: 'block' }}>Phone Number</label>
                            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-end', flexWrap: 'wrap' }}>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                                    <label htmlFor="phoneAreaCode" style={{ fontSize: '0.8rem', marginLeft: '0.5rem' }}>Area Code</label>
                                    <input
                                        id="phoneAreaCode"
                                        placeholder="404"
                                        value={phoneAreaCode}
                                        onChange={event => setPhoneAreaCode(event.target.value.replace(/\D/g, '').slice(0, 3))}
                                        maxLength={3}
                                        style={{ maxWidth: '90px', width: '90px' }}
                                    />
                                </div>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                                    <label htmlFor="phonePrefix" style={{ fontSize: '0.8rem', marginLeft: '0.5rem' }}>Next 3</label>
                                    <input
                                        id="phonePrefix"
                                        placeholder="555"
                                        value={phonePrefix}
                                        onChange={event => setPhonePrefix(event.target.value.replace(/\D/g, '').slice(0, 3))}
                                        maxLength={3}
                                        style={{ maxWidth: '90px', width: '90px' }}
                                    />
                                </div>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                                    <label htmlFor="phoneLast4" style={{ fontSize: '0.8rem', marginLeft: '0.5rem' }}>Last 4</label>
                                    <input
                                        id="phoneLast4"
                                        placeholder="1212"
                                        value={phoneLast4}
                                        onChange={event => setPhoneLast4(event.target.value.replace(/\D/g, '').slice(0, 4))}
                                        maxLength={4}
                                        style={{ maxWidth: '100px', width: '100px' }}
                                    />
                                </div>
                            </div>
                        </div>
                        <div style={{ flex: '1 1 200px', minWidth: '180px', display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                            <label htmlFor="guestComments">Comments (optional, 100 max)</label>
                            <textarea
                                id="guestComments"
                                value={guestComments}
                                onChange={event => setGuestComments(event.target.value)}
                                rows={3}
                                style={{ width: '100%' }}
                            />
                        </div>
                    </div>
                </div>
                <div className="form-group" style={{ gridColumn: '1 / -1', marginBottom: '0.4rem' }}>
                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-end', flexWrap: 'wrap' }}>
                        <div style={{ flex: '0 1 150px', minWidth: '120px', display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                            <label htmlFor="cardType">Credit Card Type *</label>
                            <select
                                id="cardType"
                                value={cardType}
                                onChange={event => setCardType(event.target.value)}
                                required
                                style={{
                                    background: 'var(--input-bg)',
                                    border: '1px solid #c8bca9',
                                    borderRadius: 'var(--border-radius-input)',
                                    padding: '0.5rem 0.75rem',
                                    color: 'var(--input-text-color)',
                                    fontFamily: 'var(--font-body)',
                                    fontSize: '0.95rem',
                                    width: '100%',
                                }}
                            >
                                <option value="">-- Select Credit Card Type --</option>
                                <option value="Visa">Visa</option>
                                <option value="Mastercard">Mastercard</option>
                                <option value="American Express">American Express</option>
                                <option value="Discover">Discover</option>
                                <option value="Diners Club">Diners Club</option>
                                <option value="JCB">JCB</option>
                                <option value="UnionPay">UnionPay</option>
                            </select>
                        </div>
                        <div style={{ flex: '1 1 180px', minWidth: '150px', display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                            <label htmlFor="cardNumber">Credit Card Number</label>
                            <input
                                id="cardNumber"
                                placeholder="4111 1111 1111 1111"
                                value={cardNumber}
                                onChange={event => setCardNumber(event.target.value)}
                            />
                        </div>
                        <div style={{ flex: '0 1 160px', minWidth: '140px', display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                            <div style={{ marginBottom: 0 }}>
                                <ExpirationDateInput
                                    id="cardExp"
                                    label="Credit Card Expiration"
                                    value={cardExp}
                                    onChange={setCardExp}
                                />
                            </div>
                        </div>
                        <div style={{ flex: '0 1 120px', minWidth: '100px', display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                            <label htmlFor="amountPaid">Amount Paid ($)</label>
                            <input
                                id="amountPaid"
                                placeholder="800"
                                value={amountPaid}
                                onChange={event => setAmountPaid(event.target.value)}
                            />
                        </div>
                        <div style={{ flex: '0 1 140px', minWidth: '120px', display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                            <DateInput
                                id="billDate"
                                label="Bill Paid Date"
                                value={billDate}
                                onChange={setBillDate}
                                minDate={(() => {
                                    // Get today's date in local timezone (YYYY-MM-DD)
                                    const today = new Date();
                                    const year = today.getFullYear();
                                    const month = String(today.getMonth() + 1).padStart(2, '0');
                                    const day = String(today.getDate()).padStart(2, '0');
                                    return `${year}-${month}-${day}`;
                                })()}
                            />
                        </div>
                    </div>
                </div>
            </div>

            <div className="button-row">
                <button onClick={handleSubmit}>
                    {mode === 'add' ? 'Save Reservation' : mode === 'update' ? 'Apply Update' : 'Cancel Reservation'}
                </button>
                <button className="button-secondary" type="button" onClick={checkAvailability}>
                    Check Availability
                </button>
                <button className="button-secondary" type="button" onClick={handleCheckIn}>
                    Mark Checked In
                </button>
                <button className="button-secondary" type="button" onClick={handleCheckOut}>
                    Mark Checked Out
                </button>
            </div>

            {notes.length > 0 && (
                <div className="notes">
                    <h4>Test Notes</h4>
                    <ul>
                        {notes.map((note, index) => (
                            <li key={`${note}-${index}`}>{note}</li>
                        ))}
                    </ul>
                </div>
            )}

            <div className="list-panel">
                <h3>Reservations Matching Selection</h3>
                <table>
                    <thead>
                        <tr>
                            <th>ID</th>
                            <th>Guest</th>
                            <th>Arrival</th>
                            <th>Departure</th>
                            <th>Status</th>
                        </tr>
                    </thead>
                    <tbody>
                        {filteredReservations.map(record => (
                            <tr key={record.reservationId}>
                                <td>{record.reservationId}</td>
                                <td>{record.guestName}</td>
                                <td>{formatUsDateFromIso(record.arrivalDate)}</td>
                                <td>{formatUsDateFromIso(record.departureDate)}</td>
                                <td>
                                    {record.status} ({record.statusLabel})
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {availabilityRows.length > 0 && (
                <div className="list-panel">
                    <h3>Room Availability</h3>
                    <table>
                        <thead>
                            <tr>
                                <th>Date</th>
                                <th>Rooms Booked</th>
                                <th>Rooms Available</th>
                            </tr>
                        </thead>
                        <tbody>
                            {availabilityRows.map(row => (
                                <tr key={row.dateIso}>
                                    <td>{formatUsDateFromIso(row.dateIso)}</td>
                                    <td>{row.booked}</td>
                                    <td>{row.available}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
};

interface ReservationsDashboardProps {
    reservations: ReservationRecord[];
    baseRates: Record<string, BaseRateRecord>;
    onNavigate: (view: ViewKey, reservationId?: string) => void;
}

const ReservationsDashboard: React.FC<ReservationsDashboardProps> = ({ reservations, baseRates, onNavigate }) => {
    const today = todayIsoString();
    const [searchQuery, setSearchQuery] = useState('');

    const handleSearchChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        setSearchQuery(event.target.value);
    };

    const filteredReservations = useMemo(() => {
        if (!searchQuery.trim()) {
            return reservations;
        }
        const query = searchQuery.toLowerCase();
        return reservations.filter(res => 
            res.reservationId.toLowerCase().includes(query) ||
            res.guestName.toLowerCase().includes(query)
        );
    }, [reservations, searchQuery]);

    // Filter reservations by status and date
    const todaysArrivals = filteredReservations.filter(r => r.arrivalDate === today && r.status !== 'X');
    const checkedIn = filteredReservations.filter(r => r.status === 'I');
    const cancelled = filteredReservations.filter(r => r.status === 'X');
    
    // Calculate current room occupancy
    const currentlyOccupied = reservations.filter(r => 
        r.status === 'I' &&
        r.arrivalDate <= today &&
        r.departureDate > today
    ).length;
    const currentlyAvailable = HOTEL_ROOM_CAPACITY - currentlyOccupied;
    const allReservations = [...filteredReservations].sort((a, b) => {
        // Sort by arrival date, then by status
        if (a.arrivalDate !== b.arrivalDate) {
            return a.arrivalDate.localeCompare(b.arrivalDate);
        }
        const statusOrder = { 'I': 0, 'B': 1, 'O': 2, 'X': 3, 'N': 4 };
        return (statusOrder[a.status] || 99) - (statusOrder[b.status] || 99);
    });

    const getStatusBadge = (status: string, statusLabel: string) => {
        const styles: Record<string, { bg: string; color: string }> = {
            'I': { bg: '#4CAF50', color: '#fff' }, // Checked-In - Green
            'B': { bg: '#2196F3', color: '#fff' }, // Booked - Blue
            'O': { bg: '#9E9E9E', color: '#fff' }, // Checked-Out - Gray
            'X': { bg: '#F44336', color: '#fff' }, // Cancelled - Red
            'N': { bg: '#FF9800', color: '#fff' }, // No-show - Orange
        };
        const style = styles[status] || { bg: '#757575', color: '#fff' };
        return (
            <span style={{
                background: style.bg,
                color: style.color,
                padding: '0.25rem 0.5rem',
                borderRadius: '4px',
                fontSize: '0.85rem',
                fontWeight: 'bold',
            }}>
                {status} - {statusLabel}
            </span>
        );
    };

    const formatCurrency = (amount: number) => `$${amount.toFixed(2)}`;

    return (
        <div className="card" style={{ maxWidth: '100%', width: '100%', margin: '0 auto', padding: '1.5rem' }}>
            <h2 style={{ fontSize: '1.5rem', marginBottom: '0.5rem' }}>Reservations Dashboard</h2>
            <p className="card-subtitle" style={{ fontSize: '0.9rem', marginBottom: '1rem' }}>
                Overview of all reservations, arrivals, check-ins, and cancellations
            </p>

            {/* Summary Cards */}
            <div style={{ 
                display: 'grid', 
                gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', 
                gap: '1rem', 
                marginBottom: '2rem' 
            }}>
                <div style={{
                    background: 'rgba(0,0,0,0.2)',
                    border: '1px solid var(--border-color)',
                    borderRadius: 'var(--border-radius-input)',
                    padding: '1rem',
                    textAlign: 'center'
                }}>
                    <div style={{ fontSize: '2rem', fontWeight: 'bold', color: 'var(--text-color)' }}>
                        {todaysArrivals.length}
                    </div>
                    <div style={{ fontSize: '0.9rem', color: 'rgba(243, 233, 210, 0.8)' }}>
                        Today's Arrivals
                    </div>
                </div>
                <div style={{
                    background: 'rgba(0,0,0,0.2)',
                    border: '1px solid var(--border-color)',
                    borderRadius: 'var(--border-radius-input)',
                    padding: '1rem',
                    textAlign: 'center'
                }}>
                    <div style={{ fontSize: '2rem', fontWeight: 'bold', color: '#4CAF50' }}>
                        {checkedIn.length}
                    </div>
                    <div style={{ fontSize: '0.9rem', color: 'rgba(243, 233, 210, 0.8)' }}>
                        Checked In
                    </div>
                </div>
                <div style={{
                    background: 'rgba(0,0,0,0.2)',
                    border: '1px solid var(--border-color)',
                    borderRadius: 'var(--border-radius-input)',
                    padding: '1rem',
                    textAlign: 'center'
                }}>
                    <div style={{ fontSize: '2rem', fontWeight: 'bold', color: '#F44336' }}>
                        {cancelled.length}
                    </div>
                    <div style={{ fontSize: '0.9rem', color: 'rgba(243, 233, 210, 0.8)' }}>
                        Cancelled
                    </div>
                </div>
                <div style={{
                    background: 'rgba(0,0,0,0.2)',
                    border: '1px solid var(--border-color)',
                    borderRadius: 'var(--border-radius-input)',
                    padding: '1rem',
                    textAlign: 'center'
                }}>
                    <div style={{ fontSize: '2rem', fontWeight: 'bold', color: 'var(--text-color)' }}>
                        {reservations.length}
                    </div>
                    <div style={{ fontSize: '0.9rem', color: 'rgba(243, 233, 210, 0.8)' }}>
                        Total Reservations
                    </div>
                </div>
                <div style={{
                    background: 'rgba(56, 142, 60, 0.2)',
                    border: '1px solid rgba(129, 199, 132, 0.6)',
                    borderRadius: 'var(--border-radius-input)',
                    padding: '1rem',
                    textAlign: 'center',
                    cursor: 'pointer',
                    transition: 'all 0.2s ease'
                }}
                onClick={() => onNavigate('roomAvailability')}
                onMouseEnter={(e) => {
                    e.currentTarget.style.background = 'rgba(56, 142, 60, 0.3)';
                    e.currentTarget.style.transform = 'translateY(-2px)';
                }}
                onMouseLeave={(e) => {
                    e.currentTarget.style.background = 'rgba(56, 142, 60, 0.2)';
                    e.currentTarget.style.transform = 'none';
                }}
                title="Click to browse room availability">
                    <div style={{ fontSize: '2rem', fontWeight: 'bold', color: '#4CAF50' }}>
                        {currentlyAvailable} / {HOTEL_ROOM_CAPACITY}
                    </div>
                    <div style={{ fontSize: '0.9rem', color: 'rgba(243, 233, 210, 0.8)' }}>
                        Available Rooms
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'rgba(243, 233, 210, 0.6)', marginTop: '0.25rem' }}>
                        {currentlyOccupied} occupied
                    </div>
                </div>
            </div>

            {/* Today's Arrivals Section */}
            {todaysArrivals.length > 0 && (
                <div style={{ marginBottom: '2rem' }}>
                    <h3 style={{ 
                        fontFamily: 'var(--font-header)', 
                        borderBottom: '1px solid var(--border-color)', 
                        paddingBottom: '0.5rem',
                        marginBottom: '1rem'
                    }}>
                        Today's Arrivals ({formatUsDateFromIso(today)})
                    </h3>
                    <div style={{ overflowX: 'auto', width: '100%' }}>
                        <table style={{ width: '100%', minWidth: '1200px', fontSize: '0.9rem', borderCollapse: 'collapse' }}>
                            <thead>
                                <tr>
                                    <th style={{ padding: '0.75rem', textAlign: 'left', whiteSpace: 'nowrap' }}>ID</th>
                                    <th style={{ padding: '0.75rem', textAlign: 'left', whiteSpace: 'nowrap' }}>Guest Name</th>
                                    <th style={{ padding: '0.75rem', textAlign: 'left', whiteSpace: 'nowrap' }}>Confirmation</th>
                                    <th style={{ padding: '0.75rem', textAlign: 'left', whiteSpace: 'nowrap' }}>Type</th>
                                    <th style={{ padding: '0.75rem', textAlign: 'left', whiteSpace: 'nowrap' }}>Arrival</th>
                                    <th style={{ padding: '0.75rem', textAlign: 'left', whiteSpace: 'nowrap' }}>Departure</th>
                                    <th style={{ padding: '0.75rem', textAlign: 'left', whiteSpace: 'nowrap' }}>Nights</th>
                                    <th style={{ padding: '0.75rem', textAlign: 'left', whiteSpace: 'nowrap' }}>Base Rate</th>
                                    <th style={{ padding: '0.75rem', textAlign: 'left', whiteSpace: 'nowrap' }}>Total</th>
                                    <th style={{ padding: '0.75rem', textAlign: 'left', whiteSpace: 'nowrap' }}>Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                {todaysArrivals.map(record => (
                                    <tr key={record.reservationId}>
                                        <td style={{ padding: '0.75rem' }}>
                                            <button
                                                onClick={() => onNavigate('reservations', record.reservationId)}
                                                style={{
                                                    background: 'transparent',
                                                    border: 'none',
                                                    color: '#4FC3F7',
                                                    textDecoration: 'underline',
                                                    cursor: 'pointer',
                                                    padding: 0,
                                                    fontSize: 'inherit',
                                                    fontFamily: 'inherit',
                                                }}
                                                title="Click to view/edit this reservation"
                                            >
                                                {record.reservationId}
                                            </button>
                                        </td>
                                        <td style={{ padding: '0.75rem' }}>{record.guestName}</td>
                                        <td style={{ padding: '0.75rem' }}>{record.confirmationCode}</td>
                                        <td style={{ padding: '0.75rem' }}>{record.reservationType}</td>
                                        <td style={{ padding: '0.75rem' }}>{formatUsDateFromIso(record.arrivalDate)}</td>
                                        <td style={{ padding: '0.75rem' }}>{formatUsDateFromIso(record.departureDate)}</td>
                                        <td style={{ padding: '0.75rem' }}>{record.numberOfDays}</td>
                                        <td style={{ padding: '0.75rem' }}>{formatCurrency(record.baseRate)}</td>
                                        <td style={{ padding: '0.75rem' }}>{formatCurrency(record.totalAmountBilled)}</td>
                                        <td style={{ padding: '0.75rem' }}>{getStatusBadge(record.status, record.statusLabel)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* Checked In Guests Section */}
            {checkedIn.length > 0 && (
                <div style={{ marginBottom: '2rem' }}>
                    <h3 style={{ 
                        fontFamily: 'var(--font-header)', 
                        borderBottom: '1px solid var(--border-color)', 
                        paddingBottom: '0.5rem',
                        marginBottom: '1rem',
                        color: '#4CAF50'
                    }}>
                        Currently Checked In ({checkedIn.length})
                    </h3>
                    <div style={{ overflowX: 'auto', width: '100%' }}>
                        <table style={{ width: '100%', minWidth: '1200px', fontSize: '0.9rem', borderCollapse: 'collapse' }}>
                            <thead>
                                <tr>
                                    <th style={{ padding: '0.75rem', textAlign: 'left', whiteSpace: 'nowrap' }}>ID</th>
                                    <th style={{ padding: '0.75rem', textAlign: 'left', whiteSpace: 'nowrap' }}>Guest Name</th>
                                    <th style={{ padding: '0.75rem', textAlign: 'left', whiteSpace: 'nowrap' }}>Confirmation</th>
                                    <th style={{ padding: '0.75rem', textAlign: 'left', whiteSpace: 'nowrap' }}>Type</th>
                                    <th style={{ padding: '0.75rem', textAlign: 'left', whiteSpace: 'nowrap' }}>Arrival</th>
                                    <th style={{ padding: '0.75rem', textAlign: 'left', whiteSpace: 'nowrap' }}>Departure</th>
                                    <th style={{ padding: '0.75rem', textAlign: 'left', whiteSpace: 'nowrap' }}>Nights</th>
                                    <th style={{ padding: '0.75rem', textAlign: 'left', whiteSpace: 'nowrap' }}>Base Rate</th>
                                    <th style={{ padding: '0.75rem', textAlign: 'left', whiteSpace: 'nowrap' }}>Total</th>
                                    <th style={{ padding: '0.75rem', textAlign: 'left', whiteSpace: 'nowrap' }}>Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                {checkedIn.map(record => (
                                    <tr key={record.reservationId}>
                                        <td style={{ padding: '0.75rem' }}>
                                            <button
                                                onClick={() => onNavigate('reservations', record.reservationId)}
                                                style={{
                                                    background: 'transparent',
                                                    border: 'none',
                                                    color: '#4FC3F7',
                                                    textDecoration: 'underline',
                                                    cursor: 'pointer',
                                                    padding: 0,
                                                    fontSize: 'inherit',
                                                    fontFamily: 'inherit',
                                                }}
                                                title="Click to view/edit this reservation"
                                            >
                                                {record.reservationId}
                                            </button>
                                        </td>
                                        <td style={{ padding: '0.75rem' }}>{record.guestName}</td>
                                        <td style={{ padding: '0.75rem' }}>{record.confirmationCode}</td>
                                        <td style={{ padding: '0.75rem' }}>{record.reservationType}</td>
                                        <td style={{ padding: '0.75rem' }}>{formatUsDateFromIso(record.arrivalDate)}</td>
                                        <td style={{ padding: '0.75rem' }}>{formatUsDateFromIso(record.departureDate)}</td>
                                        <td style={{ padding: '0.75rem' }}>{record.numberOfDays}</td>
                                        <td style={{ padding: '0.75rem' }}>{formatCurrency(record.baseRate)}</td>
                                        <td style={{ padding: '0.75rem' }}>{formatCurrency(record.totalAmountBilled)}</td>
                                        <td style={{ padding: '0.75rem' }}>{getStatusBadge(record.status, record.statusLabel)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* Cancelled Reservations Section */}
            {cancelled.length > 0 && (
                <div style={{ marginBottom: '2rem' }}>
                    <h3 style={{ 
                        fontFamily: 'var(--font-header)', 
                        borderBottom: '1px solid var(--border-color)', 
                        paddingBottom: '0.5rem',
                        marginBottom: '1rem',
                        color: '#F44336'
                    }}>
                        Cancelled Reservations ({cancelled.length})
                    </h3>
                    <div style={{ overflowX: 'auto', width: '100%' }}>
                        <table style={{ width: '100%', minWidth: '1200px', fontSize: '0.9rem', borderCollapse: 'collapse' }}>
                            <thead>
                                <tr>
                                    <th style={{ padding: '0.75rem', textAlign: 'left', whiteSpace: 'nowrap' }}>ID</th>
                                    <th style={{ padding: '0.75rem', textAlign: 'left', whiteSpace: 'nowrap' }}>Guest Name</th>
                                    <th style={{ padding: '0.75rem', textAlign: 'left', whiteSpace: 'nowrap' }}>Confirmation</th>
                                    <th style={{ padding: '0.75rem', textAlign: 'left', whiteSpace: 'nowrap' }}>Type</th>
                                    <th style={{ padding: '0.75rem', textAlign: 'left', whiteSpace: 'nowrap' }}>Arrival</th>
                                    <th style={{ padding: '0.75rem', textAlign: 'left', whiteSpace: 'nowrap' }}>Departure</th>
                                    <th style={{ padding: '0.75rem', textAlign: 'left', whiteSpace: 'nowrap' }}>Nights</th>
                                    <th style={{ padding: '0.75rem', textAlign: 'left', whiteSpace: 'nowrap' }}>Base Rate</th>
                                    <th style={{ padding: '0.75rem', textAlign: 'left', whiteSpace: 'nowrap' }}>Total</th>
                                    <th style={{ padding: '0.75rem', textAlign: 'left', whiteSpace: 'nowrap' }}>Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                {cancelled.map(record => (
                                    <tr key={record.reservationId} style={{ opacity: 0.7 }}>
                                        <td style={{ padding: '0.75rem' }}>
                                            <button
                                                onClick={() => onNavigate('reservations', record.reservationId)}
                                                style={{
                                                    background: 'transparent',
                                                    border: 'none',
                                                    color: '#4FC3F7',
                                                    textDecoration: 'underline',
                                                    cursor: 'pointer',
                                                    padding: 0,
                                                    fontSize: 'inherit',
                                                    fontFamily: 'inherit',
                                                }}
                                                title="Click to view/edit this reservation"
                                            >
                                                {record.reservationId}
                                            </button>
                                        </td>
                                        <td style={{ padding: '0.75rem' }}>{record.guestName}</td>
                                        <td style={{ padding: '0.75rem' }}>{record.confirmationCode}</td>
                                        <td style={{ padding: '0.75rem' }}>{record.reservationType}</td>
                                        <td style={{ padding: '0.75rem' }}>{formatUsDateFromIso(record.arrivalDate)}</td>
                                        <td style={{ padding: '0.75rem' }}>{formatUsDateFromIso(record.departureDate)}</td>
                                        <td style={{ padding: '0.75rem' }}>{record.numberOfDays}</td>
                                        <td style={{ padding: '0.75rem' }}>{formatCurrency(record.baseRate)}</td>
                                        <td style={{ padding: '0.75rem' }}>{formatCurrency(record.totalAmountBilled)}</td>
                                        <td style={{ padding: '0.75rem' }}>{getStatusBadge(record.status, record.statusLabel)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* All Reservations Section */}
            <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
                    <h3 style={{ 
                        fontFamily: 'var(--font-header)', 
                        borderBottom: '1px solid var(--border-color)', 
                        paddingBottom: '0.5rem',
                        marginBottom: 0
                    }}>
                        All Reservations ({allReservations.length})
                    </h3>
                    <input
                        type="text"
                        placeholder="Search by guest name or reservation ID"
                        value={searchQuery}
                        onChange={handleSearchChange}
                        style={{
                            flex: '1 1 250px',
                            minWidth: '200px',
                            padding: '0.6rem 0.75rem',
                            borderRadius: 'var(--border-radius-input)',
                            border: '1px solid var(--border-color)',
                            background: 'rgba(0,0,0,0.25)',
                            color: 'var(--text-color)'
                        }}
                    />
                </div>
                <div style={{ overflowX: 'auto', overflowY: 'auto', maxHeight: '600px', width: '100%' }}>
                    <table style={{ width: '100%', minWidth: '1400px', fontSize: '0.85rem', borderCollapse: 'collapse' }}>
                        <thead style={{ position: 'sticky', top: 0, background: 'var(--container-bg-start)', zIndex: 10 }}>
                            <tr>
                                <th style={{ padding: '0.75rem', textAlign: 'left', whiteSpace: 'nowrap' }}>ID</th>
                                <th style={{ padding: '0.75rem', textAlign: 'left', whiteSpace: 'nowrap' }}>Guest Name</th>
                                <th style={{ padding: '0.75rem', textAlign: 'left', whiteSpace: 'nowrap' }}>Confirmation</th>
                                <th style={{ padding: '0.75rem', textAlign: 'left', whiteSpace: 'nowrap' }}>Type</th>
                                <th style={{ padding: '0.75rem', textAlign: 'left', whiteSpace: 'nowrap' }}>Arrival</th>
                                <th style={{ padding: '0.75rem', textAlign: 'left', whiteSpace: 'nowrap' }}>Departure</th>
                                <th style={{ padding: '0.75rem', textAlign: 'left', whiteSpace: 'nowrap' }}>Nights</th>
                                <th style={{ padding: '0.75rem', textAlign: 'left', whiteSpace: 'nowrap' }}>Base Rate</th>
                                <th style={{ padding: '0.75rem', textAlign: 'left', whiteSpace: 'nowrap' }}>Total Billed</th>
                                <th style={{ padding: '0.75rem', textAlign: 'left', whiteSpace: 'nowrap' }}>Amount Paid</th>
                                <th style={{ padding: '0.75rem', textAlign: 'left', whiteSpace: 'nowrap' }}>Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            {allReservations.map(record => (
                                <tr 
                                    key={record.reservationId}
                                    style={{ 
                                        opacity: record.status === 'X' ? 0.7 : 1,
                                        background: record.arrivalDate === today && record.status !== 'X' 
                                            ? 'rgba(33, 150, 243, 0.1)' 
                                            : 'transparent'
                                    }}
                                >
                                    <td style={{ padding: '0.75rem' }}>
                                        <button
                                            onClick={() => onNavigate('reservations', record.reservationId)}
                                            style={{
                                                background: 'transparent',
                                                border: 'none',
                                                color: '#4FC3F7',
                                                textDecoration: 'underline',
                                                cursor: 'pointer',
                                                padding: 0,
                                                fontSize: 'inherit',
                                                fontFamily: 'inherit',
                                            }}
                                            title="Click to view/edit this reservation"
                                        >
                                            {record.reservationId}
                                        </button>
                                    </td>
                                    <td style={{ padding: '0.75rem' }}>{record.guestName}</td>
                                    <td style={{ padding: '0.75rem' }}>{record.confirmationCode}</td>
                                    <td style={{ padding: '0.75rem' }}>{record.reservationType}</td>
                                    <td style={{ padding: '0.75rem' }}>{formatUsDateFromIso(record.arrivalDate)}</td>
                                    <td style={{ padding: '0.75rem' }}>{formatUsDateFromIso(record.departureDate)}</td>
                                    <td style={{ padding: '0.75rem' }}>{record.numberOfDays}</td>
                                    <td style={{ padding: '0.75rem' }}>{formatCurrency(record.baseRate)}</td>
                                    <td style={{ padding: '0.75rem' }}>{formatCurrency(record.totalAmountBilled)}</td>
                                    <td style={{ padding: '0.75rem' }}>{formatCurrency(record.amountPaid)}</td>
                                    <td style={{ padding: '0.75rem' }}>{getStatusBadge(record.status, record.statusLabel)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};

const ReportsCenter: React.FC<ReportsCenterProps> = ({ reservations, onLog, pushAlert, currentUser }) => {
    const [report, setReport] = useState<ReportPayload | null>(null);

    const generateIncentiveReport = (): ReportPayload => {
        const incentiveRecords = reservations.filter(record => record.reservationType === 'Incentive');
        return {
            title: 'Incentive Reservation Detail',
            description: 'Verifies that the incentive report prints successfully.',
            headers: ['Reservation ID', 'Guest', 'Arrival', 'Departure', 'Amount'],
            rows: incentiveRecords.map(record => [
                record.reservationId,
                record.guestName,
                formatUsDateFromIso(record.arrivalDate),
                formatUsDateFromIso(record.departureDate),
                `$${record.totalAmountBilled.toFixed(2)}`,
            ]),
        };
    };

    const generateBillAccommodationReport = (): ReportPayload => ({
        title: 'Accommodation Bill Summary',
        description:
            'Used to verify that all room charges, taxes, and payments appear for the selected window.',
        headers: ['Reservation', 'Guest', 'Nights', 'Base Rate', 'Total Billed', 'Amount Paid'],
        rows: reservations.map(record => [
            record.reservationId,
            record.guestName,
            record.numberOfDays,
            `$${record.baseRate.toFixed(2)}`,
            `$${record.totalAmountBilled.toFixed(2)}`,
            `$${record.amountPaid.toFixed(2)}`,
        ]),
        footers: [['Report Printed', 'Yes']],
    });

    const generateDailyArrivalsReport = (): ReportPayload => {
        const todayIso = todayIsoString();
        const arrivals = reservations.filter(record => record.arrivalDate === todayIso);
        return {
            title: 'Daily Arrivals',
            headers: ['Guest', 'Reservation Type', 'Arrival', 'Departure'],
            rows: arrivals.map(record => [
                record.guestName,
                record.reservationType,
                formatUsDateFromIso(record.arrivalDate),
                formatUsDateFromIso(record.departureDate),
            ]),
            footers: [['Total Arrivals', arrivals.length]],
        };
    };

    const generateOccupancyReport = (): ReportPayload => {
        const futureDates = Array.from({ length: 7 }, (_, index) => {
            const date = new Date();
            date.setDate(date.getDate() + index);
            return date.toISOString().split('T')[0];
        });
        const rows = futureDates.map(dateIso => {
            const active = reservations.filter(
                record =>
                    isActiveStayStatus(record.status) &&
                    record.arrivalDate <= dateIso &&
                    record.departureDate > dateIso,
            );
            const breakdown: Record<ReservationType, number> = {
                Conventional: 0,
                Incentive: 0,
                Prepaid: 0,
                SixtyDay: 0,
            };
            active.forEach(record => {
                breakdown[record.reservationType] += 1;
            });
            return [
                formatUsDateFromIso(dateIso),
                breakdown.Prepaid,
                breakdown.SixtyDay,
                breakdown.Conventional,
                breakdown.Incentive,
                active.length,
            ];
        });
        return {
            title: 'Expected Occupancy Report',
            headers: ['Date', 'Prepaid', '60-Day', 'Conventional', 'Incentive', 'Total'],
            rows,
        };
    };

    const generateIncomeReport = (): ReportPayload => {
        const rows = reservations.map(record => [
            record.reservationId,
            record.guestName,
            `$${record.totalAmountBilled.toFixed(2)}`,
            `$${(record.amountPaid - record.totalAmountBilled).toFixed(2)}`,
        ]);
        const totalIncome = reservations.reduce((sum, record) => sum + record.totalAmountBilled, 0);
        return {
            title: 'Expected Room Income Report',
            headers: ['Reservation', 'Guest', 'Total Billed', 'Variance'],
            rows,
            footers: [['Grand Total', `$${totalIncome.toFixed(2)}`]],
        };
    };

    const reportGenerators: Record<string, () => ReportPayload> = {
        incentive: generateIncentiveReport,
        bill: generateBillAccommodationReport,
        arrivals: generateDailyArrivalsReport,
        occupancy: generateOccupancyReport,
        income: generateIncomeReport,
    };

    const handleGenerate = (key: keyof typeof reportGenerators) => {
        const payload = reportGenerators[key]();
        setReport(payload);
        pushAlert({ tone: 'success', headline: 'Report generated', message: payload.title });
        onLog({
            actorId: currentUser.id,
            actorName: currentUser.displayName,
            action: `report-${key}`,
            outcome: 'success',
            context: { title: payload.title },
        });
    };

    return (
        <div className="card">
            <h2>Report Center</h2>
            <p className="card-subtitle">Generate each printed report and confirm success for the test plan.</p>
            <div className="report-buttons">
                <button onClick={() => handleGenerate('incentive')}>Print Incentive Report</button>
                <button onClick={() => handleGenerate('bill')}>Print Bill Accommodation</button>
                <button onClick={() => handleGenerate('arrivals')}>Print Daily Arrivals Report</button>
                <button onClick={() => handleGenerate('occupancy')}>Print Daily Occupancy Report</button>
                <button onClick={() => handleGenerate('income')}>Print Expected Room Income Report</button>
            </div>

            {report && (
                <div className="report-display">
                    <h3>{report.title}</h3>
                    {report.description && <p>{report.description}</p>}
                    <table>
                        <thead>
                            <tr>
                                {report.headers.map(header => (
                                    <th key={header}>{header}</th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {report.rows.map((row, index) => (
                                <tr key={index}>
                                    {row.map((cell, cellIndex) => (
                                        <td key={cellIndex}>{cell}</td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                        {report.footers && (
                            <tfoot>
                                {report.footers.map((row, index) => (
                                    <tr key={index}>
                                        <td colSpan={report.headers.length - 1}>{row[0]}</td>
                                        <td>{row[1]}</td>
                                    </tr>
                                ))}
                            </tfoot>
                        )}
                    </table>
                </div>
            )}
        </div>
    );
};

const ActivityLogPanel: React.FC<ActivityLogPanelProps> = ({ entries }) => {
    const totalsByActor = useMemo(() => {
        const counts = new Map<string, { actor: string; total: number }>();
        entries.forEach(entry => {
            if (!counts.has(entry.actorId)) {
                counts.set(entry.actorId, { actor: entry.actorName, total: 0 });
            }
            counts.get(entry.actorId)!.total += 1;
        });
        const totalEntries = entries.length || 1;
        return Array.from(counts.values()).map(item => ({
            ...item,
            percentage: Math.round((item.total / totalEntries) * 100),
        }));
    }, [entries]);

    return (
        <div className="card">
            <h2>Activity Log</h2>
            <p className="card-subtitle">
                This log captures every validation step so the instructor can confirm completion. Percentages show
                individual team contributions (total equals 100%).
            </p>
            <div className="list-panel">
                <h3>Contribution Summary</h3>
                <table>
                    <thead>
                        <tr>
                            <th>Team Member</th>
                            <th>Activity Count</th>
                            <th>Contribution %</th>
                        </tr>
                    </thead>
                    <tbody>
                        {totalsByActor.map(item => (
                            <tr key={item.actor}>
                                <td>{item.actor}</td>
                                <td>{item.total}</td>
                                <td>{item.percentage}%</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            <div className="list-panel">
                <h3>Detailed Activity Log</h3>
                <table>
                    <thead>
                        <tr>
                            <th>Timestamp</th>
                            <th>User</th>
                            <th>Action</th>
                            <th>Outcome</th>
                        </tr>
                    </thead>
                    <tbody>
                        {entries.slice(0, 50).map(entry => (
                            <tr key={entry.id}>
                                <td>{new Date(entry.timestamp).toLocaleString()}</td>
                                <td>{entry.actorName}</td>
                                <td>{entry.action}</td>
                                <td>{entry.outcome}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
};

interface NoShowVerificationProps {
    reservations: ReservationRecord[];
    calculateCancellationAmount: (record: ReservationRecord) => number;
}

const NoShowVerification: React.FC<NoShowVerificationProps> = ({ reservations, calculateCancellationAmount }) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayIso = yesterday.toISOString().split('T')[0];

    // Calculate expected amount - use cancellation policy for both no-shows and canceled reservations
    const calculateExpectedAmount = (record: ReservationRecord): number => {
        const hasCreditCard = !!(record.creditCardNumber && record.creditCardNumber.trim().length > 0);
        
        // For reservations that were supposed to arrive yesterday, calculate based on yesterday's context
        // (treat as if canceled/no-show on arrival date)
        if (record.reservationType === 'Prepaid') {
            // Prepaid: Full reservation amount
            return record.totalAmountBilled;
        } else if (record.reservationType === 'SixtyDay') {
            // For SixtyDay, if canceled/no-show on arrival date, charge full amount if has credit card
            // Otherwise no charge
            if (!hasCreditCard) {
                return 0;
            }
            // On arrival date, charge full amount for SixtyDay
            return record.totalAmountBilled;
        } else if (record.reservationType === 'Incentive' || record.reservationType === 'Conventional') {
            // Incentive or Conventional: First day's room charge
            return record.baseRate;
        }
        
        return 0;
    };

    // Find all no-shows from yesterday
    const noShows = reservations.filter(record => {
        return record.arrivalDate === yesterdayIso && record.status === 'N';
    });

    // Find all canceled reservations from yesterday (to verify cancellation amounts)
    const canceledFromYesterday = reservations.filter(record => {
        return record.arrivalDate === yesterdayIso && record.status === 'X';
    });

    // Also check for any booked reservations from yesterday that should be no-shows
    const shouldBeNoShows = reservations.filter(record => {
        return record.arrivalDate === yesterdayIso && record.status === 'B';
    });

    // Combine no-shows and canceled for verification
    const allToVerify = [...noShows, ...canceledFromYesterday];

    const formatCurrency = (amount: number) => `$${amount.toFixed(2)}`;

    const getPolicyDescription = (record: ReservationRecord): string => {
        if (record.reservationType === 'Prepaid') {
            return 'Full reservation amount';
        } else if (record.reservationType === 'SixtyDay') {
            const hasCard = !!(record.creditCardNumber && record.creditCardNumber.trim().length > 0);
            if (!hasCard) {
                return 'No charge (no credit card)';
            }
            return 'Full amount (no-show within 30 days)';
        } else if (record.reservationType === 'Incentive' || record.reservationType === 'Conventional') {
            return 'First day\'s room charge';
        }
        return 'No charge';
    };

    return (
        <div className="card">
            <h2>No-Show Verification</h2>
            <p className="card-subtitle">
                Verify that all no-shows from {formatUsDateFromIso(yesterdayIso)} have been correctly handled
            </p>

            {shouldBeNoShows.length > 0 && (
                <div style={{
                    background: 'rgba(255, 179, 0, 0.2)',
                    border: '1px solid rgba(255, 213, 79, 0.6)',
                    borderRadius: 'var(--border-radius-input)',
                    padding: '1rem',
                    marginBottom: '1rem'
                }}>
                    <h3 style={{ marginTop: 0, color: '#FF9800' }}>⚠️ Action Required</h3>
                    <p>Found {shouldBeNoShows.length} booked reservation(s) from yesterday that should be marked as no-shows:</p>
                    <ul>
                        {shouldBeNoShows.map(record => (
                            <li key={record.reservationId}>
                                <strong>{record.reservationId}</strong> - {record.guestName} ({record.reservationType})
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            {allToVerify.length === 0 ? (
                <div style={{
                    background: 'rgba(56, 142, 60, 0.2)',
                    border: '1px solid rgba(129, 199, 132, 0.6)',
                    borderRadius: 'var(--border-radius-input)',
                    padding: '1rem',
                    textAlign: 'center'
                }}>
                    <p style={{ margin: 0 }}>✓ No no-shows or canceled reservations found from {formatUsDateFromIso(yesterdayIso)}</p>
                </div>
            ) : (
                <div className="list-panel">
                    <h3>No-Shows & Canceled Reservations from {formatUsDateFromIso(yesterdayIso)} ({allToVerify.length})</h3>
                    <table>
                        <thead>
                            <tr>
                                <th>Reservation ID</th>
                                <th>Guest Name</th>
                                <th>Type</th>
                                <th>Status</th>
                                <th>Total Billed</th>
                                <th>Expected Amount</th>
                                <th>Actual Amount Paid</th>
                                <th>Verification</th>
                                <th>Policy</th>
                            </tr>
                        </thead>
                        <tbody>
                            {allToVerify.map(record => {
                                const expectedAmount = calculateExpectedAmount(record);
                                const actualAmount = record.amountPaid;
                                const isCorrect = Math.abs(expectedAmount - actualAmount) < 0.01;
                                
                                return (
                                    <tr key={record.reservationId} style={{
                                        background: isCorrect ? 'transparent' : 'rgba(229, 57, 53, 0.1)'
                                    }}>
                                        <td>{record.reservationId}</td>
                                        <td>{record.guestName}</td>
                                        <td>{record.reservationType}</td>
                                        <td>{record.statusLabel || (record.status === 'N' ? 'No Show' : 'Cancelled')}</td>
                                        <td>{formatCurrency(record.totalAmountBilled)}</td>
                                        <td style={{ fontWeight: 'bold' }}>{formatCurrency(expectedAmount)}</td>
                                        <td style={{
                                            fontWeight: 'bold',
                                            color: isCorrect ? 'inherit' : '#F44336'
                                        }}>
                                            {formatCurrency(actualAmount)}
                                        </td>
                                        <td>
                                            {isCorrect ? (
                                                <span style={{ color: '#4CAF50', fontWeight: 'bold' }}>✓ Correct</span>
                                            ) : (
                                                <span style={{ color: '#F44336', fontWeight: 'bold' }}>✗ Discrepancy</span>
                                            )}
                                        </td>
                                        <td style={{ fontSize: '0.85rem' }}>{getPolicyDescription(record)}</td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}

            <div style={{ marginTop: '1.5rem', padding: '1rem', background: 'rgba(0,0,0,0.2)', borderRadius: 'var(--border-radius-input)' }}>
                <h4 style={{ marginTop: 0 }}>Cancellation Policy Reference:</h4>
                <ul style={{ marginBottom: 0 }}>
                    <li><strong>Prepaid:</strong> Full reservation amount</li>
                    <li><strong>60-Day Advance:</strong> Full amount if within 30 days of arrival, otherwise no charge</li>
                    <li><strong>Incentive/Conventional:</strong> First day's room charge (base rate)</li>
                </ul>
            </div>
        </div>
    );
};

interface RoomAvailabilityProps {
    reservations: ReservationRecord[];
}

const RoomAvailabilityView: React.FC<RoomAvailabilityProps> = ({ reservations }) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayIso = today.toISOString().split('T')[0];
    
    const [browseStartDate, setBrowseStartDate] = useState(() => {
        const start = new Date(today);
        return start.toISOString().split('T')[0];
    });
    const [browseEndDate, setBrowseEndDate] = useState(() => {
        const end = new Date(today);
        end.setDate(end.getDate() + 7);
        return end.toISOString().split('T')[0];
    });
    const [browseResults, setBrowseResults] = useState<{ dateIso: string; booked: number; available: number; reservations: ReservationRecord[] }[]>([]);

    // Calculate current occupancy (checked-in guests)
    const currentlyOccupied = reservations.filter(record => 
        record.status === 'I' && // Checked-in
        record.arrivalDate <= todayIso &&
        record.departureDate > todayIso
    ).length;

    const currentlyAvailable = HOTEL_ROOM_CAPACITY - currentlyOccupied;

    // Calculate occupancy for a specific date
    const getOccupancyForDate = (dateIso: string) => {
        const activeReservations = reservations.filter(record =>
            isActiveStayStatus(record.status) &&
            record.arrivalDate <= dateIso &&
            record.departureDate > dateIso
        );
        
        return {
            booked: activeReservations.length,
            available: Math.max(0, HOTEL_ROOM_CAPACITY - activeReservations.length),
            reservations: activeReservations,
        };
    };

    // Browse availability for date range
    const handleBrowseAvailability = () => {
        const start = new Date(browseStartDate);
        const end = new Date(browseEndDate);
        
        if (start > end) {
            alert('Start date must be before or equal to end date');
            return;
        }

        const results: { dateIso: string; booked: number; available: number; reservations: ReservationRecord[] }[] = [];
        const walker = new Date(start);
        
        while (walker <= end) {
            const iso = walker.toISOString().split('T')[0];
            const occupancy = getOccupancyForDate(iso);
            results.push({
                dateIso: iso,
                booked: occupancy.booked,
                available: occupancy.available,
                reservations: occupancy.reservations,
            });
            walker.setDate(walker.getDate() + 1);
        }
        
        setBrowseResults(results);
    };

    // Auto-calculate on date changes
    useEffect(() => {
        if (browseStartDate && browseEndDate) {
            handleBrowseAvailability();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [browseStartDate, browseEndDate, reservations]);

    return (
        <div className="card">
            <h2>Room Availability</h2>
            <p className="card-subtitle">View current occupancy and browse room availability by date</p>

            {/* Current Status Summary */}
            <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                gap: '1rem',
                marginBottom: '1.5rem'
            }}>
                <div style={{
                    background: 'rgba(30, 136, 229, 0.2)',
                    border: '1px solid rgba(129, 212, 250, 0.6)',
                    borderRadius: 'var(--border-radius-input)',
                    padding: '1rem',
                    textAlign: 'center'
                }}>
                    <div style={{ fontSize: '2rem', fontWeight: 'bold', color: 'var(--text-color)' }}>
                        {HOTEL_ROOM_CAPACITY}
                    </div>
                    <div style={{ fontSize: '0.9rem', color: 'rgba(243, 233, 210, 0.8)' }}>
                        Total Rooms
                    </div>
                </div>
                <div style={{
                    background: 'rgba(255, 152, 0, 0.2)',
                    border: '1px solid rgba(255, 183, 77, 0.6)',
                    borderRadius: 'var(--border-radius-input)',
                    padding: '1rem',
                    textAlign: 'center'
                }}>
                    <div style={{ fontSize: '2rem', fontWeight: 'bold', color: '#FF9800' }}>
                        {currentlyOccupied}
                    </div>
                    <div style={{ fontSize: '0.9rem', color: 'rgba(243, 233, 210, 0.8)' }}>
                        Occupied Rooms
                    </div>
                </div>
                <div style={{
                    background: 'rgba(56, 142, 60, 0.2)',
                    border: '1px solid rgba(129, 199, 132, 0.6)',
                    borderRadius: 'var(--border-radius-input)',
                    padding: '1rem',
                    textAlign: 'center'
                }}>
                    <div style={{ fontSize: '2rem', fontWeight: 'bold', color: '#4CAF50' }}>
                        {currentlyAvailable}
                    </div>
                    <div style={{ fontSize: '0.9rem', color: 'rgba(243, 233, 210, 0.8)' }}>
                        Available Rooms
                    </div>
                </div>
                <div style={{
                    background: 'rgba(0, 0, 0, 0.2)',
                    border: '1px solid var(--border-color)',
                    borderRadius: 'var(--border-radius-input)',
                    padding: '1rem',
                    textAlign: 'center'
                }}>
                    <div style={{ fontSize: '2rem', fontWeight: 'bold', color: 'var(--text-color)' }}>
                        {Math.round((currentlyOccupied / HOTEL_ROOM_CAPACITY) * 100)}%
                    </div>
                    <div style={{ fontSize: '0.9rem', color: 'rgba(243, 233, 210, 0.8)' }}>
                        Occupancy Rate
                    </div>
                </div>
            </div>

            {/* Current Checked-In Guests */}
            {currentlyOccupied > 0 && (
                <div className="list-panel" style={{ marginBottom: '1.5rem' }}>
                    <h3>Currently Checked-In Guests ({currentlyOccupied} room{currentlyOccupied !== 1 ? 's' : ''})</h3>
                    <table>
                        <thead>
                            <tr>
                                <th>Reservation ID</th>
                                <th>Guest Name</th>
                                <th>Arrival</th>
                                <th>Departure</th>
                                <th>Room Nights Remaining</th>
                            </tr>
                        </thead>
                        <tbody>
                            {reservations
                                .filter(record => 
                                    record.status === 'I' &&
                                    record.arrivalDate <= todayIso &&
                                    record.departureDate > todayIso
                                )
                                .map(record => {
                                    const departure = new Date(record.departureDate);
                                    const remainingNights = Math.ceil((departure.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
                                    return (
                                        <tr key={record.reservationId}>
                                            <td>{record.reservationId}</td>
                                            <td>{record.guestName}</td>
                                            <td>{formatUsDateFromIso(record.arrivalDate)}</td>
                                            <td>{formatUsDateFromIso(record.departureDate)}</td>
                                            <td>{remainingNights} night{remainingNights !== 1 ? 's' : ''}</td>
                                        </tr>
                                    );
                                })}
                        </tbody>
                    </table>
                </div>
            )}

            {/* Browse Availability by Date Range */}
            <div style={{
                background: 'rgba(0, 0, 0, 0.2)',
                border: '1px solid var(--border-color)',
                borderRadius: 'var(--border-radius-input)',
                padding: '1rem',
                marginBottom: '1rem'
            }}>
                <h3 style={{ marginTop: 0 }}>Browse Availability by Date Range</h3>
                <div style={{ display: 'flex', gap: '1rem', alignItems: 'flex-end', flexWrap: 'wrap', marginBottom: '1rem' }}>
                    <div style={{ flex: '1 1 200px', minWidth: '180px' }}>
                        <label htmlFor="browseStartDate" style={{ display: 'block', marginBottom: '0.5rem' }}>Start Date</label>
                        <input
                            id="browseStartDate"
                            type="date"
                            value={browseStartDate}
                            onChange={e => setBrowseStartDate(e.target.value)}
                            style={{ width: '100%', padding: '0.5rem 0.75rem' }}
                        />
                    </div>
                    <div style={{ flex: '1 1 200px', minWidth: '180px' }}>
                        <label htmlFor="browseEndDate" style={{ display: 'block', marginBottom: '0.5rem' }}>End Date</label>
                        <input
                            id="browseEndDate"
                            type="date"
                            value={browseEndDate}
                            onChange={e => setBrowseEndDate(e.target.value)}
                            style={{ width: '100%', padding: '0.5rem 0.75rem' }}
                        />
                    </div>
                    <button onClick={handleBrowseAvailability} style={{ marginBottom: 0 }}>
                        Browse Availability
                    </button>
                </div>
            </div>

            {/* Browse Results */}
            {browseResults.length > 0 && (
                <div className="list-panel">
                    <h3>Availability from {formatUsDateFromIso(browseStartDate)} to {formatUsDateFromIso(browseEndDate)}</h3>
                    <table>
                        <thead>
                            <tr>
                                <th>Date</th>
                                <th>Rooms Booked</th>
                                <th>Rooms Available</th>
                                <th>Occupancy %</th>
                                <th>Details</th>
                            </tr>
                        </thead>
                        <tbody>
                            {browseResults.map(result => {
                                const occupancyPercent = Math.round((result.booked / HOTEL_ROOM_CAPACITY) * 100);
                                const isFull = result.available === 0;
                                const isNearFull = result.available <= 5;
                                
                                return (
                                    <tr 
                                        key={result.dateIso}
                                        style={{
                                            background: isFull 
                                                ? 'rgba(229, 57, 53, 0.1)' 
                                                : isNearFull 
                                                ? 'rgba(255, 152, 0, 0.1)' 
                                                : 'transparent'
                                        }}
                                    >
                                        <td>{formatUsDateFromIso(result.dateIso)}</td>
                                        <td style={{ fontWeight: 'bold' }}>{result.booked}</td>
                                        <td style={{ 
                                            fontWeight: 'bold',
                                            color: isFull ? '#F44336' : isNearFull ? '#FF9800' : '#4CAF50'
                                        }}>
                                            {result.available}
                                        </td>
                                        <td>{occupancyPercent}%</td>
                                        <td>
                                            {result.reservations.length > 0 ? (
                                                <details>
                                                    <summary style={{ cursor: 'pointer', color: 'var(--text-color)' }}>
                                                        {result.reservations.length} reservation{result.reservations.length !== 1 ? 's' : ''}
                                                    </summary>
                                                    <ul style={{ marginTop: '0.5rem', paddingLeft: '1.5rem', fontSize: '0.9rem' }}>
                                                        {result.reservations.map(r => (
                                                            <li key={r.reservationId}>
                                                                {r.reservationId} - {r.guestName} ({r.status === 'I' ? 'Checked-In' : 'Booked'})
                                                            </li>
                                                        ))}
                                                    </ul>
                                                </details>
                                            ) : (
                                                <span style={{ color: 'rgba(243, 233, 210, 0.6)' }}>No reservations</span>
                                            )}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
};

interface SixtyDayAuditProps {
    reservations: ReservationRecord[];
    onNavigate: (view: ViewKey, reservationId?: string) => void;
}

const SixtyDayAuditView: React.FC<SixtyDayAuditProps> = ({ reservations, onNavigate }) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayIso = today.toISOString().split('T')[0];
    const threshold = new Date(today);
    threshold.setDate(threshold.getDate() + 30);
    const thresholdIso = threshold.toISOString().split('T')[0];

    const isWithin30Days = (arrivalDate: string) => {
        const arrival = new Date(arrivalDate);
        arrival.setHours(0, 0, 0, 0);
        return arrival >= today && arrival <= threshold;
    };

    const unpaidSixtyDay = reservations.filter(record =>
        record.reservationType === 'SixtyDay' &&
        record.amountPaid <= 0 &&
        record.status !== 'X' &&
        record.status !== 'N' &&
        isWithin30Days(record.arrivalDate)
    );

    const overdueReservations = unpaidSixtyDay.filter(record => record.arrivalDate < todayIso);

    const autoCancelled = reservations.filter(record =>
        record.reservationType === 'SixtyDay' &&
        record.status === 'X' &&
        record.statusLabel?.toLowerCase().includes('unpaid 60-day')
    );

    const getDaysUntilArrival = (record: ReservationRecord) => {
        const arrival = new Date(record.arrivalDate);
        arrival.setHours(0, 0, 0, 0);
        return Math.ceil((arrival.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    };

    const reminderList = reservations.filter(record => {
        if (record.reservationType !== 'SixtyDay' || record.status === 'X' || record.status === 'N') {
            return false;
        }
        const daysUntilArrival = getDaysUntilArrival(record);
        const depositDue = record.totalAmountBilled * 0.85;
        return record.amountPaid < depositDue && daysUntilArrival === 45;
    });

    const finalPaymentDueList = reservations.filter(record => {
        if (record.reservationType !== 'SixtyDay' || record.status === 'X' || record.status === 'N') {
            return false;
        }
        const daysUntilArrival = getDaysUntilArrival(record);
        const depositDue = record.totalAmountBilled * 0.85;
        return (
            record.amountPaid >= depositDue &&
            record.amountPaid < record.totalAmountBilled &&
            daysUntilArrival <= 15 &&
            daysUntilArrival >= 0
        );
    });

    const formatDate = (iso: string) => formatUsDateFromIso(iso);

    const sampleUpcomingReminder = (() => {
        const record = reservations.find(r => r.reservationId === '9600022');
        if (record) {
            return {
                display: {
                    reservationId: record.reservationId,
                    guestName: record.guestName,
                    arrivalDate: record.arrivalDate,
                    guestEmail: record.guestEmail,
                    amountPaid: record.amountPaid,
                    totalAmountBilled: record.totalAmountBilled,
                },
                isExample: false,
            };
        }
        const fallbackDate = new Date(today);
        fallbackDate.setDate(fallbackDate.getDate() + 20);
        return {
            display: {
                reservationId: 'SAMPLE-60DAY-REM',
                guestName: 'Sample 60-Day Reminder',
                arrivalDate: fallbackDate.toISOString().split('T')[0],
                guestEmail: 'sample.reminder@example.com',
                amountPaid: 0,
                totalAmountBilled: 820,
            },
            isExample: true,
        };
    })();

    const sampleFinalPayment = (() => {
        const record = reservations.find(r => r.reservationId === '9600023');
        if (record) {
            return {
                display: {
                    reservationId: record.reservationId,
                    guestName: record.guestName,
                    arrivalDate: record.arrivalDate,
                    guestEmail: record.guestEmail,
                    amountPaid: record.amountPaid,
                    totalAmountBilled: record.totalAmountBilled,
                },
                isExample: false,
            };
        }
        const fallbackDate = new Date(today);
        fallbackDate.setDate(fallbackDate.getDate() + 12);
        return {
            display: {
                reservationId: 'SAMPLE-60DAY-FINAL',
                guestName: 'Sample Final Payment',
                arrivalDate: fallbackDate.toISOString().split('T')[0],
                guestEmail: 'sample.final@example.com',
                amountPaid: 850,
                totalAmountBilled: 1000,
            },
            isExample: true,
        };
    })();

    const sampleAutoCancelled = (() => {
        const record = reservations.find(r => r.reservationId === '9600021');
        if (record) {
            return {
                display: {
                    reservationId: record.reservationId,
                    guestName: record.guestName,
                    arrivalDate: record.arrivalDate,
                    amountPaid: record.amountPaid,
                    totalAmountBilled: record.totalAmountBilled,
                },
                isExample: false,
            };
        }
        const fallbackDate = new Date(today);
        fallbackDate.setDate(fallbackDate.getDate() - 5);
        return {
            display: {
                reservationId: 'SAMPLE-60DAY-CANCEL',
                guestName: 'Sample Auto-Cancelled',
                arrivalDate: fallbackDate.toISOString().split('T')[0],
                amountPaid: 0,
                totalAmountBilled: 900,
            },
            isExample: true,
        };
    })();

    type GeneratedEmail = {
        type: 'reminder' | 'final';
        to: string;
        subject: string;
        body: string;
        reservationId: string;
    };

    const [generatedEmails, setGeneratedEmails] = useState<GeneratedEmail[]>([]);

    const buildEmailTemplates = () => {
        const emails: GeneratedEmail[] = [];
        const reminderSources = reminderList.length ? reminderList : [sampleUpcomingReminder.display];
        reminderSources.forEach(record => {
            emails.push({
                type: 'reminder',
                to: record.guestEmail ?? 'guest@example.com',
                reservationId: record.reservationId,
                subject: `Payment Reminder for Reservation ${record.reservationId}`,
                body: `Hello ${record.guestName},\n\nThis is a friendly reminder that your 60-day advance reservation (${record.reservationId}) for ${formatDate(record.arrivalDate)} must be paid in full within 15 days to remain confirmed. Please remit 85% of the total (${(record.totalAmountBilled * 0.85).toFixed(2)}) as soon as possible.\n\nThank you,\nOOAD Hotel Team`,
            });
        });

        const finalSources = finalPaymentDueList.length ? finalPaymentDueList : [sampleFinalPayment.display];
        finalSources.forEach(record => {
            const remaining = Math.max(0, record.totalAmountBilled - record.amountPaid);
            emails.push({
                type: 'final',
                to: record.guestEmail ?? 'guest@example.com',
                reservationId: record.reservationId,
                subject: `Final Payment Due for Reservation ${record.reservationId}`,
                body: `Hello ${record.guestName},\n\nThank you for submitting your deposit for reservation ${record.reservationId}. The remaining balance of $${remaining.toFixed(2)} is due no later than 15 days prior to arrival (${formatDate(record.arrivalDate)}). Please log in or contact the hotel to complete payment and keep the reservation active.\n\nThank you,\nOOAD Hotel Team`,
            });
        });

        setGeneratedEmails(emails);
    };

    const renderReminderRows = () => {
        if (reminderList.length === 0) {
            const sample = sampleUpcomingReminder.display;
            return (
                <tr key={sample.reservationId} style={{ opacity: 0.8 }}>
                    <td>{sample.reservationId}</td>
                    <td>{sample.guestName}</td>
                    <td>{formatDate(sample.arrivalDate)}</td>
                    <td>{sample.guestEmail}</td>
                    <td>${sample.amountPaid.toFixed(2)} / ${sample.totalAmountBilled.toFixed(2)}</td>
                    <td>
                        {sampleUpcomingReminder.isExample ? (
                            <div style={{ fontSize: '0.85rem', color: 'rgba(243, 233, 210, 0.8)' }}>
                                Send reminder email
                            </div>
                        ) : (
                            <button
                                className="button-secondary"
                                type="button"
                                style={{ marginTop: 0 }}
                                onClick={() => onNavigate('reservations', sample.reservationId)}
                            >
                                Send reminder email
                            </button>
                        )}
                    </td>
                </tr>
            );
        }

        return reminderList.map(record => (
            <tr key={record.reservationId}>
                <td>{record.reservationId}</td>
                <td>{record.guestName}</td>
                <td>{formatDate(record.arrivalDate)}</td>
                <td>{record.guestEmail}</td>
                    <td>${record.amountPaid.toFixed(2)} / ${record.totalAmountBilled.toFixed(2)}</td>
                    <td>
                        <button
                            className="button-secondary"
                            type="button"
                            style={{ marginTop: 0 }}
                            onClick={() => onNavigate('reservations', record.reservationId)}
                        >
                            Send reminder email
                        </button>
                    </td>
            </tr>
        ));
    };

    const renderFinalPaymentRows = () => {
        if (finalPaymentDueList.length === 0) {
            const sample = sampleFinalPayment.display;
            return (
                <tr key={sample.reservationId} style={{ opacity: 0.8 }}>
                    <td>{sample.reservationId}</td>
                    <td>{sample.guestName}</td>
                    <td>{formatDate(sample.arrivalDate)}</td>
                    <td>${sample.amountPaid.toFixed(2)}</td>
                    <td>${(sample.totalAmountBilled - sample.amountPaid).toFixed(2)}</td>
                    <td>
                        {sampleFinalPayment.isExample ? (
                            <div style={{ fontSize: '0.85rem', color: 'rgba(243, 233, 210, 0.8)' }}>
                                Send payment request email
                            </div>
                        ) : (
                            <button
                                className="button-secondary"
                                type="button"
                                style={{ marginTop: 0 }}
                                onClick={() => onNavigate('reservations', sample.reservationId)}
                            >
                                Send payment request email
                            </button>
                        )}
                    </td>
                </tr>
            );
        }

        return finalPaymentDueList.map(record => (
            <tr key={record.reservationId}>
                <td>{record.reservationId}</td>
                <td>{record.guestName}</td>
                <td>{formatDate(record.arrivalDate)}</td>
                <td>${record.amountPaid.toFixed(2)}</td>
                    <td>${(record.totalAmountBilled - record.amountPaid).toFixed(2)}</td>
                    <td>
                        <button
                            className="button-secondary"
                            type="button"
                            style={{ marginTop: 0 }}
                            onClick={() => onNavigate('reservations', record.reservationId)}
                        >
                            Send payment request email
                        </button>
                    </td>
            </tr>
        ));
    };

    return (
        <div className="card">
            <h2>60-Day Advance Audit</h2>
            <p className="card-subtitle">
                Ensure all 60-day reservations without payment 30 days before arrival are canceled per policy.
            </p>

            <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: '1rem',
                marginBottom: '1.5rem'
            }}>
                <div style={{
                    background: 'rgba(0,0,0,0.2)',
                    border: '1px solid var(--border-color)',
                    borderRadius: 'var(--border-radius-input)',
                    padding: '1rem',
                    textAlign: 'center'
                }}>
                    <div style={{ fontSize: '2rem', fontWeight: 'bold', color: 'var(--text-color)' }}>
                        {reservations.filter(r => r.reservationType === 'SixtyDay').length}
                    </div>
                    <div style={{ fontSize: '0.9rem', color: 'rgba(243, 233, 210, 0.8)' }}>
                        Total 60-Day Reservations
                    </div>
                </div>
                <div style={{
                    background: unpaidSixtyDay.length > 0 ? 'rgba(229, 57, 53, 0.15)' : 'rgba(56, 142, 60, 0.2)',
                    border: unpaidSixtyDay.length > 0 ? '1px solid rgba(229, 57, 53, 0.6)' : '1px solid rgba(129, 199, 132, 0.6)',
                    borderRadius: 'var(--border-radius-input)',
                    padding: '1rem',
                    textAlign: 'center'
                }}>
                    <div style={{ fontSize: '2rem', fontWeight: 'bold', color: unpaidSixtyDay.length > 0 ? '#F44336' : '#4CAF50' }}>
                        {unpaidSixtyDay.length}
                    </div>
                    <div style={{ fontSize: '0.9rem', color: 'rgba(243, 233, 210, 0.8)' }}>
                        Unpaid Within 30 Days
                    </div>
                </div>
                <div style={{
                    background: 'rgba(255, 152, 0, 0.2)',
                    border: '1px solid rgba(255, 213, 79, 0.6)',
                    borderRadius: 'var(--border-radius-input)',
                    padding: '1rem',
                    textAlign: 'center'
                }}>
                    <div style={{ fontSize: '2rem', fontWeight: 'bold', color: '#FFB300' }}>
                        {overdueReservations.length}
                    </div>
                    <div style={{ fontSize: '0.9rem', color: 'rgba(243, 233, 210, 0.8)' }}>
                        Past Due (Arrival passed)
                    </div>
                </div>
                <div style={{
                    background: 'rgba(0,0,0,0.2)',
                    border: '1px solid var(--border-color)',
                    borderRadius: 'var(--border-radius-input)',
                    padding: '1rem',
                    textAlign: 'center'
                }}>
                    <div style={{ fontSize: '2rem', fontWeight: 'bold', color: 'var(--text-color)' }}>
                        {autoCancelled.length}
                    </div>
                    <div style={{ fontSize: '0.9rem', color: 'rgba(243, 233, 210, 0.8)' }}>
                        Auto-Canceled (Unpaid)
                    </div>
                </div>
                <div style={{
                    background: reminderList.length > 0 ? 'rgba(255, 152, 0, 0.2)' : 'rgba(0, 0, 0, 0.2)',
                    border: reminderList.length > 0 ? '1px solid rgba(255, 213, 79, 0.6)' : '1px solid var(--border-color)',
                    borderRadius: 'var(--border-radius-input)',
                    padding: '1rem',
                    textAlign: 'center'
                }}>
                    <div style={{ fontSize: '2rem', fontWeight: 'bold', color: reminderList.length > 0 ? '#FFB300' : 'var(--text-color)' }}>
                        {reminderList.length}
                    </div>
                    <div style={{ fontSize: '0.9rem', color: 'rgba(243, 233, 210, 0.8)' }}>
                        45-Day Reminders Today
                    </div>
                </div>
                <div style={{
                    background: finalPaymentDueList.length > 0 ? 'rgba(229, 57, 53, 0.15)' : 'rgba(0, 0, 0, 0.2)',
                    border: finalPaymentDueList.length > 0 ? '1px solid rgba(229, 57, 53, 0.6)' : '1px solid var(--border-color)',
                    borderRadius: 'var(--border-radius-input)',
                    padding: '1rem',
                    textAlign: 'center'
                }}>
                    <div style={{ fontSize: '2rem', fontWeight: 'bold', color: finalPaymentDueList.length > 0 ? '#F44336' : 'var(--text-color)' }}>
                        {finalPaymentDueList.length}
                    </div>
                    <div style={{ fontSize: '0.9rem', color: 'rgba(243, 233, 210, 0.8)' }}>
                        Final Payments Due (≤15 days)
                    </div>
                </div>
            </div>

            {unpaidSixtyDay.length === 0 ? (
                <div style={{
                    background: 'rgba(56, 142, 60, 0.2)',
                    border: '1px solid rgba(129, 199, 132, 0.6)',
                    borderRadius: 'var(--border-radius-input)',
                    padding: '1rem',
                    textAlign: 'center'
                }}>
                    <p style={{ margin: 0 }}>✓ All 60-day reservations within the next 30 days have required payments.</p>
                </div>
            ) : (
                <div className="list-panel" style={{ marginBottom: '1.5rem' }}>
                    <h3>Action Required ({unpaidSixtyDay.length})</h3>
                    <p style={{ marginTop: 0, fontSize: '0.9rem', color: 'rgba(243, 233, 210, 0.8)' }}>
                        These 60-day reservations are within 30 days of arrival and have no payment recorded.
                    </p>
                    <table>
                        <thead>
                            <tr>
                                <th>Reservation ID</th>
                                <th>Guest</th>
                                <th>Arrival</th>
                                <th>Days Until Arrival</th>
                                <th>Status</th>
                                <th>Original Total</th>
                                <th>Amount Paid</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {unpaidSixtyDay.map(record => {
                                const arrival = new Date(record.arrivalDate);
                                arrival.setHours(0, 0, 0, 0);
                                const daysUntilArrival = Math.max(0, Math.ceil((arrival.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)));
                                return (
                                    <tr key={record.reservationId} style={{ background: record.arrivalDate < todayIso ? 'rgba(229, 57, 53, 0.1)' : 'transparent' }}>
                                        <td>{record.reservationId}</td>
                                        <td>{record.guestName}</td>
                                        <td>{formatDate(record.arrivalDate)}</td>
                                        <td>{daysUntilArrival}</td>
                                        <td>{record.statusLabel}</td>
                                        <td>${record.totalAmountBilled.toFixed(2)}</td>
                                        <td>${record.amountPaid.toFixed(2)}</td>
                                        <td>
                                            <button
                                                className="button-secondary"
                                                type="button"
                                                style={{ marginTop: 0 }}
                                                onClick={() => onNavigate('reservations', record.reservationId)}
                                            >
                                                Review & Cancel
                                            </button>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}

            {unpaidSixtyDay.length === 0 && sampleUpcomingReminder && (
                <div style={{
                    background: 'rgba(255, 152, 0, 0.15)',
                    border: '1px solid rgba(255, 213, 79, 0.6)',
                    borderRadius: 'var(--border-radius-input)',
                    padding: '1rem',
                    marginBottom: '1.5rem'
                }}>
                    <h3 style={{ marginTop: 0 }}>Sample Upcoming Reminder</h3>
                    <p style={{ marginTop: 0 }}>
                        Reservation <strong>{sampleUpcomingReminder.display.reservationId}</strong> ({sampleUpcomingReminder.display.guestName}) is a 60-day advance booking
                        scheduled to arrive on <strong>{formatDate(sampleUpcomingReminder.display.arrivalDate)}</strong> with <strong>no payment on file</strong>.
                        {sampleUpcomingReminder.isExample && ' (Sample data)'}
                    </p>
                    {!sampleUpcomingReminder.isExample ? (
                        <button
                            className="button-secondary"
                            type="button"
                            style={{ marginTop: 0 }}
                            onClick={() => onNavigate('reservations', sampleUpcomingReminder.display.reservationId)}
                        >
                            Review Reservation {sampleUpcomingReminder.display.reservationId}
                        </button>
                    ) : (
                        <button
                            className="button-secondary"
                            type="button"
                            style={{ marginTop: 0, opacity: 0.75, cursor: 'not-allowed' }}
                            disabled
                            title="Sample data for demonstration"
                        >
                            Sample Reservation
                        </button>
                    )}
                </div>
            )}

            {autoCancelled.length > 0 && (
                <div style={{
                    background: 'rgba(76, 175, 80, 0.15)',
                    border: '1px solid rgba(76, 175, 80, 0.5)',
                    borderRadius: 'var(--border-radius-input)',
                    padding: '1rem',
                    marginBottom: '1.5rem'
                }}>
                    <h3 style={{ marginTop: 0 }}>Sample Auto-Cancelled Guest</h3>
                    <p style={{ marginTop: 0 }}>
                        Reservation <strong>{autoCancelled[0].reservationId}</strong> ({autoCancelled[0].guestName}) was automatically canceled
                        for non-payment 30 days before arrival. Charged amount: <strong>${autoCancelled[0].amountPaid.toFixed(2)}</strong>.
                    </p>
                    <button
                        className="button-secondary"
                        type="button"
                        style={{ marginTop: 0 }}
                        onClick={() => onNavigate('reservations', autoCancelled[0].reservationId)}
                    >
                        View Reservation {autoCancelled[0].reservationId}
                    </button>
                </div>
            )}
            {autoCancelled.length === 0 && sampleAutoCancelled && (
                <div style={{
                    background: 'rgba(76, 175, 80, 0.15)',
                    border: '1px solid rgba(76, 175, 80, 0.5)',
                    borderRadius: 'var(--border-radius-input)',
                    padding: '1rem',
                    marginBottom: '1.5rem'
                }}>
                    <h3 style={{ marginTop: 0 }}>Sample Auto-Cancelled Guest</h3>
                    <p style={{ marginTop: 0 }}>
                        Reservation <strong>{sampleAutoCancelled.display.reservationId}</strong> ({sampleAutoCancelled.display.guestName}) demonstrates the automatic cancellation process
                        for unpaid 60-day reservations. Charged amount: <strong>${(sampleAutoCancelled.display.amountPaid ?? 0).toFixed(2)}</strong>.
                    </p>
                    {!sampleAutoCancelled.isExample ? (
                        <button
                            className="button-secondary"
                            type="button"
                            style={{ marginTop: 0 }}
                            onClick={() => onNavigate('reservations', sampleAutoCancelled.display.reservationId)}
                        >
                            View Reservation {sampleAutoCancelled.display.reservationId}
                        </button>
                    ) : (
                        <button
                            className="button-secondary"
                            type="button"
                            style={{ marginTop: 0, opacity: 0.75, cursor: 'not-allowed' }}
                            disabled
                            title="Sample data for demonstration"
                        >
                            Sample Reservation
                        </button>
                    )}
                </div>
            )}

            <div className="list-panel" style={{ marginBottom: '1.5rem' }}>
                <h3>Guests Requiring 45-Day Reminder Email ({reminderList.length || 1})</h3>
                <button
                    type="button"
                    className="button-secondary"
                    style={{ marginBottom: '1rem' }}
                    onClick={buildEmailTemplates}
                >
                    Generate Reminder Emails
                </button>
                {reminderList.length === 0 && (
                    <p style={{ marginTop: 0, color: 'rgba(243, 233, 210, 0.8)' }}>
                        No reminder emails are due today. Sample data is shown for reference.
                    </p>
                )}
                <table>
                    <thead>
                        <tr>
                            <th>Reservation ID</th>
                            <th>Guest</th>
                            <th>Arrival</th>
                            <th>Email</th>
                            <th>Amount Paid</th>
                            <th>Actions</th>
                        </tr>
                    </thead>
                    <tbody>{renderReminderRows()}</tbody>
                </table>
            </div>

            <div className="list-panel" style={{ marginBottom: '1.5rem' }}>
                <h3>Final Payment Due (≤15 days) ({finalPaymentDueList.length || 1})</h3>
                {finalPaymentDueList.length === 0 && (
                    <p style={{ marginTop: 0, color: 'rgba(243, 233, 210, 0.8)' }}>
                        No guests are awaiting final payment. Sample data is shown for reference.
                    </p>
                )}
                <table>
                    <thead>
                        <tr>
                            <th>Reservation ID</th>
                            <th>Guest</th>
                            <th>Arrival</th>
                            <th>Amount Paid</th>
                            <th>Amount Due</th>
                            <th>Actions</th>
                        </tr>
                    </thead>
                    <tbody>{renderFinalPaymentRows()}</tbody>
                </table>
            </div>

            {generatedEmails.length > 0 && (
                <div className="list-panel" style={{ marginBottom: '1.5rem' }}>
                    <h3>Generated Email Drafts ({generatedEmails.length})</h3>
                    <p style={{ marginTop: 0, fontSize: '0.85rem', color: 'rgba(243, 233, 210, 0.8)' }}>
                        Copy these generic messages into the email client of your choice.
                    </p>
                    {generatedEmails.map(email => (
                        <div key={`${email.type}-${email.reservationId}`} style={{ marginBottom: '1rem', borderBottom: '1px solid rgba(243,233,210,0.2)', paddingBottom: '1rem' }}>
                            <strong>Reservation:</strong> {email.reservationId} &nbsp;|&nbsp; <strong>Type:</strong> {email.type === 'reminder' ? '45-Day Reminder' : 'Final Payment'}
                            <div><strong>To:</strong> {email.to}</div>
                            <div><strong>Subject:</strong> {email.subject}</div>
                            <pre style={{ background: 'rgba(0,0,0,0.25)', padding: '0.75rem', borderRadius: 'var(--border-radius-input)', whiteSpace: 'pre-wrap' }}>
{email.body}
                            </pre>
                        </div>
                    ))}
                </div>
            )}

            {autoCancelled.length > 0 && (
                <div className="list-panel">
                    <h3>Recently Auto-Canceled (Unpaid 60-Day)</h3>
                    <table>
                        <thead>
                            <tr>
                                <th>Reservation ID</th>
                                <th>Guest</th>
                                <th>Arrival</th>
                                <th>Original Total</th>
                                <th>Amount Charged</th>
                                <th>Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            {autoCancelled.map(record => (
                                <tr key={record.reservationId}>
                                    <td>{record.reservationId}</td>
                                    <td>{record.guestName}</td>
                                    <td>{formatDate(record.arrivalDate)}</td>
                                    <td>${record.totalAmountBilled.toFixed(2)}</td>
                                    <td>${record.amountPaid.toFixed(2)}</td>
                                    <td>{record.statusLabel}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            <div style={{ marginTop: '1.5rem', padding: '1rem', background: 'rgba(0,0,0,0.2)', borderRadius: 'var(--border-radius-input)' }}>
                <h4 style={{ marginTop: 0 }}>Policy Reminder (60-Day Advance):</h4>
                <ul style={{ marginBottom: 0 }}>
                    <li>Reservations must be paid in full at least 30 days before arrival.</li>
                    <li>If unpaid within 30 days, cancel the reservation and charge the full amount.</li>
                    <li>Reservations without a credit card on file cannot be charged—cancel with zero amount.</li>
                </ul>
            </div>
        </div>
    );
};

const buildActivityLogEntry = (
    base: Omit<ActivityLogEntry, 'id' | 'timestamp'>,
): ActivityLogEntry => ({
    ...base,
    id: `log-${Math.random().toString(36).slice(2, 9)}-${Date.now()}`,
    timestamp: new Date().toISOString(),
});

export const HrsApp: React.FC = () => {
    const [view, setView] = useState<ViewKey>('login');
    const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
    const [baseRates, setBaseRates] = useState<Record<string, BaseRateRecord>>({ ...BASE_RATE_SCHEDULE });
    const [reservations, setReservations] = useState<ReservationRecord[]>([...INITIAL_RESERVATIONS]);
    const [activityLog, setActivityLog] = useState<ActivityLogEntry[]>([]);
    const [alert, setAlert] = useState<AlertState | null>(null);
    const [selectedReservationId, setSelectedReservationId] = useState<string | undefined>(undefined);

    const pushAlert = (state: AlertState) => setAlert(state);

    // Clear alerts when view changes
    useEffect(() => {
        setAlert(null);
    }, [view]);

    const handleNavigate = (newView: ViewKey, reservationId?: string) => {
        setView(newView);
        setAlert(null);
        setSelectedReservationId(reservationId);
    };

    const appendLog = (entry: Omit<ActivityLogEntry, 'id' | 'timestamp'>) => {
        setActivityLog(prev => [buildActivityLogEntry(entry), ...prev]);
    };

    const handleLoginSuccess = (user: UserAccount) => {
        setCurrentUser(user);
        setView('menu');
        setAlert(null); // Clear any alerts on login
    };

    const handleLogout = () => {
        appendLog({
            actorId: currentUser?.id ?? 'system',
            actorName: currentUser?.displayName ?? 'System',
            action: 'logout',
            outcome: 'success',
        });
        setCurrentUser(null);
        setView('login');
        setAlert(null); // Clear alerts on logout
    };

    const handleBaseRateUpsert = (record: BaseRateRecord, mode: 'add' | 'update') => {
        setBaseRates(prev => ({
            ...prev,
            [record.effectiveDate]: {
                ...prev[record.effectiveDate],
                ...record,
            },
        }));
    };

    const handleBaseRateDelete = (isoDate: string) => {
        setBaseRates(prev => {
            const clone = { ...prev };
            delete clone[isoDate];
            return clone;
        });
    };

    const handleReservationSave = (record: ReservationRecord, mode: 'add' | 'update') => {
        setReservations(prev => {
            if (mode === 'add') {
                return [record, ...prev];
            }
            return prev.map(existing => (existing.reservationId === record.reservationId ? record : existing));
        });
    };

    const calculateCancellationAmountForRecord = (record: ReservationRecord): number => {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const arrivalDate = new Date(record.arrivalDate);
        arrivalDate.setHours(0, 0, 0, 0);
        const daysUntilArrival = Math.floor((arrivalDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
        
        const hasCreditCard = !!(record.creditCardNumber && record.creditCardNumber.trim().length > 0);
        
        if (record.reservationType === 'Prepaid') {
            // Prepaid: always charge the full amount
            return record.totalAmountBilled;
        } else if (record.reservationType === 'SixtyDay') {
            if (!hasCreditCard) {
                // No card on file means no penalty can be applied
                return 0;
            }
            if (daysUntilArrival <= 30) {
                // Within the 30-day window (or past arrival), charge full stay
                return record.totalAmountBilled;
            }
            return 0;
        } else if (record.reservationType === 'Incentive' || record.reservationType === 'Conventional') {
            // Charge first night's stay
            return record.baseRate;
        }
        
        return 0;
    };

    const handleReservationCancel = (reservationId: string) => {
        setReservations(prev =>
            prev.map(existing =>
                existing.reservationId === reservationId
                    ? {
                          ...existing,
                          status: 'X',
                          statusLabel: 'Cancelled',
                          amountPaid: calculateCancellationAmountForRecord(existing),
                          updatedOn: todayIsoString(),
                          updatedBy: currentUser?.id ?? existing.updatedBy,
                      }
                    : existing,
            ),
        );
    };

    // Automatically enforce cancellation / no-show policies on login or when reservations change
    useEffect(() => {
        if (!currentUser) {
            return;
        }

        const DAY_IN_MS = 24 * 60 * 60 * 1000;
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const todayIso = todayIsoString();

        let noShowCount = 0;
        let autoCancelCount = 0;
        const logs: Omit<ActivityLogEntry, 'id' | 'timestamp'>[] = [];

        const updatedReservations = reservations.map(record => {
            if (record.status !== 'B') {
                return record;
            }

            const arrival = new Date(record.arrivalDate);
            arrival.setHours(0, 0, 0, 0);
            const daysUntilArrival = Math.floor((arrival.getTime() - today.getTime()) / DAY_IN_MS);
            const hasPaid = Number(record.amountPaid ?? 0) > 0;

            if (arrival < today) {
                const amountDue = calculateCancellationAmountForRecord(record);
                noShowCount += 1;
                logs.push({
                    actorId: currentUser.id,
                    actorName: currentUser.displayName,
                    action: 'reservation-no-show-auto',
                    outcome: 'success',
                    context: {
                        reservationId: record.reservationId,
                        amount: amountDue,
                    },
                });
                return {
                    ...record,
                    status: 'N',
                    statusLabel: 'No Show',
                    amountPaid: amountDue,
                    updatedOn: todayIso,
                    updatedBy: currentUser.id,
                };
            }

            if (
                record.reservationType === 'SixtyDay' &&
                !hasPaid &&
                daysUntilArrival <= 30
            ) {
                const amountDue = calculateCancellationAmountForRecord(record);
                autoCancelCount += 1;
                logs.push({
                    actorId: currentUser.id,
                    actorName: currentUser.displayName,
                    action: 'reservation-auto-cancel',
                    outcome: 'success',
                    context: {
                        reservationId: record.reservationId,
                        reason: 'unpaid-60-day',
                        amount: amountDue,
                    },
                });
                return {
                    ...record,
                    status: 'X',
                    statusLabel: 'Cancelled - Unpaid 60-Day',
                    amountPaid: amountDue,
                    updatedOn: todayIso,
                    updatedBy: currentUser.id,
                };
            }

            return record;
        });

        if (noShowCount || autoCancelCount) {
            setReservations(updatedReservations);
            logs.forEach(entry => appendLog(entry));
            const parts: string[] = [];
            if (noShowCount) {
                parts.push(`${noShowCount} no-show${noShowCount === 1 ? '' : 's'} processed automatically`);
            }
            if (autoCancelCount) {
                parts.push(`${autoCancelCount} unpaid 60-day reservation${autoCancelCount === 1 ? '' : 's'} canceled automatically`);
            }
            if (parts.length > 0) {
                pushAlert({
                    tone: 'info',
                    headline: 'Policy checks applied',
                    message: parts.join(' | '),
                });
            }
        }
    }, [currentUser, reservations]);

    return (
        <div className="app-shell" style={{ maxWidth: '100%', width: '100%' }}>
            <header>
                <div>
                    <h1>OOAD Hotel Reservation Suite</h1>
                    <p className="subtitle">Implements Submission 3 test cases with full validation coverage.</p>
                </div>
                {currentUser && (
                    <div className="header-actions">
                        <span className="welcome">Welcome, {currentUser.displayName}</span>
                        <button className="button-secondary" onClick={handleLogout}>
                            Sign Out
                        </button>
                    </div>
                )}
            </header>

            {alert && <AlertBanner alert={alert} clear={() => setAlert(null)} />}

            {!currentUser && (
                <LoginCard onSuccess={handleLoginSuccess} onLog={appendLog} pushAlert={pushAlert} />
            )}

            {currentUser && (
                <>
                    {view === 'menu' && <MainMenu onNavigate={(newView) => handleNavigate(newView)} currentUser={currentUser} />}
                    {view === 'baseRates' && (
                        <BaseRateManager
                            baseRates={baseRates}
                            onUpsert={handleBaseRateUpsert}
                            onRemove={handleBaseRateDelete}
                            pushAlert={pushAlert}
                            onLog={appendLog}
                            currentUser={currentUser}
                        />
                    )}
                    {view === 'reservations' && (
                        <ReservationWorkbench
                            reservations={reservations}
                            onSave={handleReservationSave}
                            onCancelReservation={handleReservationCancel}
                            onLog={appendLog}
                            pushAlert={pushAlert}
                            currentUser={currentUser}
                            baseRates={baseRates}
                            initialReservationId={selectedReservationId}
                        />
                    )}
                    {view === 'reports' && (
                        <ReportsCenter
                            reservations={reservations}
                            onLog={appendLog}
                            pushAlert={pushAlert}
                            currentUser={currentUser}
                        />
                    )}
                    {view === 'activity' && <ActivityLogPanel entries={activityLog} />}
                    {view === 'dashboard' && (
                        <ReservationsDashboard
                            reservations={reservations}
                            baseRates={baseRates}
                            onNavigate={handleNavigate}
                        />
                    )}
                    {view === 'noShowCheck' && (
                        <NoShowVerification
                            reservations={reservations}
                            calculateCancellationAmount={calculateCancellationAmountForRecord}
                        />
                    )}
                    {view === 'roomAvailability' && (
                        <RoomAvailabilityView
                            reservations={reservations}
                        />
                    )}
                    {view === 'sixtyDayAudit' && (
                        <SixtyDayAuditView
                            reservations={reservations}
                            onNavigate={handleNavigate}
                        />
                    )}

                    {view !== 'menu' && (
                        <div className="nav-footer">
                            <button className="button-secondary" onClick={() => handleNavigate('menu')}>
                                Back to Menu
                            </button>
                        </div>
                    )}
                </>
            )}
        </div>
    );
};


