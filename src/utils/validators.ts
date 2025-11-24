import { FieldValidator, ValidationResult } from '../types';
import { CARD_EXP_REGEX, validateIsoDate } from './dates';

const makeError = (message: string): ValidationResult => ({ ok: false, message });

export const requireValue: FieldValidator = value => {
    if (!value || value.trim().length === 0) {
        return makeError('Value is required.');
    }
    return { ok: true };
};

export const validateEmployeeId: FieldValidator = value => {
    if (!value || value.trim().length === 0) {
        return makeError('User number is required.');
    }
    const trimmed = value.trim();
    if (!/^\d{7}$/.test(trimmed)) {
        return makeError('User number must be exactly 7 digits.');
    }
    return { ok: true };
};

export const validatePassword: FieldValidator = value => {
    if (!value || value.trim().length === 0) {
        return makeError('Password is required.');
    }
    if (value.trim().length < 4) {
        return makeError('Password must be at least 4 characters.');
    }
    return { ok: true };
};

export const validateAlphaField = (maxLength: number, label: string): FieldValidator => value => {
    if (!value || value.trim().length === 0) {
        return makeError(`${label} is required.`);
    }
    const trimmed = value.trim();
    if (trimmed.length > maxLength) {
        return makeError(`${label} cannot exceed ${maxLength} characters.`);
    }
    if (!/^[A-Za-z ,.'-]+$/.test(trimmed)) {
        return makeError(`${label} cannot include digits or special characters.`);
    }
    return { ok: true };
};

export const validateAddress: FieldValidator = value => {
    if (!value || value.trim().length === 0) {
        return makeError('Guest address is required.');
    }
    const trimmed = value.trim();
    if (trimmed.length > 75) {
        return makeError('Guest address cannot exceed 75 characters.');
    }
    if (!/\d+/.test(trimmed) || !/,/.test(trimmed) || !/\b[A-Z]{2}\b/.test(trimmed) || !/\d{5}$/.test(trimmed)) {
        return makeError('Guest address must include street, city, state abbreviation, and 5-digit ZIP.');
    }
    return { ok: true };
};

export const validatePhone: FieldValidator = value => {
    if (!value || value.trim().length === 0) {
        return makeError('Guest phone number is required.');
    }
    const trimmed = value.trim();
    const normalized = trimmed.replace(/[^\d]/g, '');
    if (normalized.length !== 10) {
        return makeError('Guest phone number must have 10 digits.');
    }
    return { ok: true };
};

export const validateEmail: FieldValidator = value => {
    if (!value || value.trim().length === 0) {
        return makeError('Guest email address is required.');
    }
    const trimmed = value.trim();
    if (trimmed.length > 40) {
        return makeError('Guest email address cannot exceed 40 characters.');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
        return makeError('Guest email address must be valid.');
    }
    return { ok: true };
};

export const validateComments = (maxLength: number): FieldValidator => value => {
    if (!value) {
        return { ok: true };
    }
    if (value.length > maxLength) {
        return makeError(`Comments cannot exceed ${maxLength} characters.`);
    }
    return { ok: true };
};

export const validateCreditCardNumber: FieldValidator = value => {
    if (!value || value.trim().length === 0) {
        return makeError('Credit card number is required.');
    }
    const normalized = value.replace(/\s+/g, '');
    if (!/^\d{13,19}$/.test(normalized)) {
        return makeError('Credit card number must be 13-19 digits.');
    }
    return { ok: true };
};

export const validateCreditCardType: FieldValidator = value => {
    if (!value || value.trim().length === 0) {
        return makeError('Credit card type is required.');
    }
    const trimmed = value.trim();
    if (trimmed.length > 15) {
        return makeError('Credit card type cannot exceed 15 characters.');
    }
    if (!/^[A-Za-z ]+$/.test(trimmed)) {
        return makeError('Credit card type cannot include digits or special characters.');
    }
    return { ok: true };
};

export const validateExpiration: FieldValidator = value => {
    if (!value || value.trim().length === 0) {
        return makeError('Expiration date is required.');
    }
    const trimmed = value.trim();
    if (!CARD_EXP_REGEX.test(trimmed)) {
        return makeError('Expiration date must be in MM-YYYY format.');
    }
    const [month, year] = trimmed.split('-').map(Number);
    const now = new Date();
    const thisMonth = now.getMonth() + 1;
    const thisYear = now.getFullYear();
    if (year < thisYear || (year === thisYear && month < thisMonth)) {
        return makeError('Expiration date must be in the future.');
    }
    if (year > thisYear + 15) {
        return makeError('Expiration date cannot be more than 15 years ahead.');
    }
    return { ok: true };
};

export const validateIsoDateField = (label: string): FieldValidator => value => {
    const result = validateIsoDate(value, label);
    return result.ok ? { ok: true } : result;
};

export const validateAmount: FieldValidator = value => {
    if (!value || value.trim().length === 0) {
        return makeError('Amount is required.');
    }
    const numeric = Number(value);
    if (Number.isNaN(numeric) || numeric <= 0) {
        return makeError('Amount must be a positive number.');
    }
    if (numeric > 50000) {
        return makeError('Amount exceeds allowed maximum.');
    }
    return { ok: true };
};

export const validateNumericDays: FieldValidator = value => {
    if (!value || value.trim().length === 0) {
        return makeError('Number of days is required.');
    }
    if (!/^\d+$/.test(value.trim())) {
        return makeError('Number of days must contain digits only.');
    }
    const numeric = parseInt(value.trim(), 10);
    if (numeric <= 0 || numeric > 14) {
        return makeError('Number of days must be between 1 and 14.');
    }
    return { ok: true };
};


