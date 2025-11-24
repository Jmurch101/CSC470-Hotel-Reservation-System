import { ValidationResult } from '../types';

export const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
export const US_DATE_REGEX = /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])-(\d{4})$/;
export const CARD_EXP_REGEX = /^(0[1-9]|1[0-2])-(\d{4})$/;

export const formatISODate = (date: Date): string => date.toISOString().split('T')[0];

export const todayIsoString = (): string => formatISODate(new Date());

export const formatUsDateFromIso = (isoDate: string): string => {
    if (!ISO_DATE_REGEX.test(isoDate)) {
        return isoDate;
    }
    const [year, month, day] = isoDate.split('-');
    return `${month}-${day}-${year}`;
};

// Additional date format regexes
export const ISO_DATE_INPUT_REGEX = /^\d{4}-\d{2}-\d{2}$/;
export const US_DATE_SLASH_REGEX = /^(0[1-9]|1[0-2])\/(0[1-9]|[12]\d|3[01])\/(\d{4})$/;
export const US_DATE_SPACE_REGEX = /^(0[1-9]|1[0-2])\s+(0[1-9]|[12]\d|3[01])\s+(\d{4})$/;
export const RELATIVE_DATE_REGEX = /^([+-]?\d+)\s*(days?|d)$/i;
export const NATURAL_DATE_REGEX = /^(today|tomorrow|yesterday|next\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday)|this\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday))$/i;

/**
 * Parses natural language date expressions
 */
const parseNaturalLanguage = (input: string): Date | null => {
    const lower = input.toLowerCase().trim();
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (lower === 'today') {
        return new Date(today);
    }
    
    if (lower === 'tomorrow') {
        const tomorrow = new Date(today);
        tomorrow.setDate(today.getDate() + 1);
        return tomorrow;
    }
    
    if (lower === 'yesterday') {
        const yesterday = new Date(today);
        yesterday.setDate(today.getDate() - 1);
        return yesterday;
    }

    // Parse "next Monday", "next Tuesday", etc.
    const nextMatch = lower.match(/^next\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday)$/);
    if (nextMatch) {
        const dayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
        const targetDay = dayNames.indexOf(nextMatch[1]);
        const result = new Date(today);
        const currentDay = result.getDay();
        let daysUntil = targetDay - currentDay;
        if (daysUntil <= 0) {
            daysUntil += 7; // Next week
        }
        result.setDate(result.getDate() + daysUntil);
        return result;
    }

    // Parse "this Monday", "this Tuesday", etc.
    const thisMatch = lower.match(/^this\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday)$/);
    if (thisMatch) {
        const dayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
        const targetDay = dayNames.indexOf(thisMatch[1]);
        const result = new Date(today);
        const currentDay = result.getDay();
        let daysUntil = targetDay - currentDay;
        if (daysUntil < 0) {
            daysUntil += 7; // Next week if already passed
        }
        result.setDate(result.getDate() + daysUntil);
        return result;
    }

    return null;
};

/**
 * Parses relative date expressions like "+3 days", "-5 days"
 */
const parseRelativeDate = (input: string): Date | null => {
    const match = input.match(RELATIVE_DATE_REGEX);
    if (!match) {
        return null;
    }
    const days = parseInt(match[1], 10);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const result = new Date(today);
    result.setDate(today.getDate() + days);
    return result;
};

/**
 * Enhanced date parser that supports multiple formats:
 * - MM-DD-YYYY (standard US format)
 * - MM/DD/YYYY (US format with slashes)
 * - YYYY-MM-DD (ISO format)
 * - Natural language: "today", "tomorrow", "yesterday", "next Monday", "this Friday"
 * - Relative: "+3 days", "-5 days", "3d"
 */
export const toIsoDate = (dateInput: string): ValidationResult & { isoDate?: string } => {
    if (!dateInput || dateInput.trim().length === 0) {
        return { ok: false, message: 'Date value is required.' };
    }
    const trimmed = dateInput.trim();
    let parsedDate: Date | null = null;
    let monthStr: string = '';
    let dayStr: string = '';
    let yearStr: string = '';

    // Try natural language parsing first
    const naturalDate = parseNaturalLanguage(trimmed);
    if (naturalDate) {
        parsedDate = naturalDate;
        yearStr = naturalDate.getFullYear().toString();
        monthStr = String(naturalDate.getMonth() + 1).padStart(2, '0');
        dayStr = String(naturalDate.getDate()).padStart(2, '0');
    }

    // Try relative date parsing
    if (!parsedDate) {
        const relativeDate = parseRelativeDate(trimmed);
        if (relativeDate) {
            parsedDate = relativeDate;
            yearStr = relativeDate.getFullYear().toString();
            monthStr = String(relativeDate.getMonth() + 1).padStart(2, '0');
            dayStr = String(relativeDate.getDate()).padStart(2, '0');
        }
    }

    // Try ISO format (YYYY-MM-DD)
    if (!parsedDate && ISO_DATE_INPUT_REGEX.test(trimmed)) {
        const [year, month, day] = trimmed.split('-');
        monthStr = month;
        dayStr = day;
        yearStr = year;
        parsedDate = new Date(`${year}-${month}-${day}`);
    }

    // Try US format with hyphens (MM-DD-YYYY)
    if (!parsedDate && US_DATE_REGEX.test(trimmed)) {
        const parts = trimmed.split('-');
        monthStr = parts[0];
        dayStr = parts[1];
        yearStr = parts[2];
        parsedDate = new Date(`${yearStr}-${monthStr}-${dayStr}`);
    }

    // Try US format with slashes (MM/DD/YYYY)
    if (!parsedDate && US_DATE_SLASH_REGEX.test(trimmed)) {
        const parts = trimmed.split('/');
        monthStr = parts[0];
        dayStr = parts[1];
        yearStr = parts[2];
        parsedDate = new Date(`${yearStr}-${monthStr}-${dayStr}`);
    }

    // Try US format with spaces (MM DD YYYY)
    if (!parsedDate && US_DATE_SPACE_REGEX.test(trimmed)) {
        const parts = trimmed.split(/\s+/);
        monthStr = parts[0];
        dayStr = parts[1];
        yearStr = parts[2];
        parsedDate = new Date(`${yearStr}-${monthStr}-${dayStr}`);
    }

    if (!parsedDate || Number.isNaN(parsedDate.getTime())) {
        return { 
            ok: false, 
            message: 'Invalid date format. Try: MM-DD-YYYY, YYYY-MM-DD, "today", "tomorrow", or "+3 days"' 
        };
    }

    const month = Number(monthStr);
    const day = Number(dayStr);
    const year = Number(yearStr);

    const lastDay = new Date(year, month, 0).getDate();
    if (day < 1 || day > lastDay) {
        return { ok: false, message: 'Day entered is not valid with the month entered.' };
    }

    return {
        ok: true,
        isoDate: `${yearStr}-${monthStr}-${dayStr}`,
    };
};

export const calculateNights = (arrivalIso: string, departureIso: string): number => {
    const arrivalDate = new Date(arrivalIso);
    const departureDate = new Date(departureIso);
    const diff = departureDate.getTime() - arrivalDate.getTime();
    return Math.max(0, Math.round(diff / (1000 * 60 * 60 * 24)));
};

export const validateIsoDate = (value: string, label: string): ValidationResult => {
    if (!value || value.trim().length === 0) {
        return { ok: false, message: `${label} is required.` };
    }
    const trimmed = value.trim();
    if (!ISO_DATE_REGEX.test(trimmed)) {
        return {
            ok: false,
            message: `${label} must use YYYY-MM-DD format (10 characters).`,
        };
    }

    const date = new Date(trimmed);
    if (Number.isNaN(date.getTime())) {
        return { ok: false, message: `${label} is not a valid calendar date.` };
    }

    const [year, month, day] = trimmed.split('-').map(Number);
    if (month < 1 || month > 12) {
        return { ok: false, message: `${label} month must be between 01 and 12.` };
    }
    const lastDay = new Date(year, month, 0).getDate();
    if (day < 1 || day > lastDay) {
        return { ok: false, message: `${label} day must exist within the month entered.` };
    }
    return { ok: true };
};

export const validateReservationWindow = (arrivalUs: string, nights: number): ValidationResult & { isoArrival?: string; isoDeparture?: string } => {
    const arrivalResult = toIsoDate(arrivalUs);
    if (!arrivalResult.ok || !arrivalResult.isoDate) {
        return arrivalResult;
    }

    if (!Number.isFinite(nights) || nights <= 0) {
        return { ok: false, message: 'Number of nights must be at least 1.' };
    }
    if (nights > 14) {
        return { ok: false, message: 'Number of nights cannot exceed 14.' };
    }

    const arrivalDate = new Date(arrivalResult.isoDate);
    const departure = new Date(arrivalDate);
    departure.setDate(arrivalDate.getDate() + nights);
    const isoDeparture = formatISODate(departure);

    return { ok: true, isoArrival: arrivalResult.isoDate, isoDeparture };
};



