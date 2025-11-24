import { BaseRateRecord } from '../types';
import { formatISODate, todayIsoString } from '../utils/dates';

const DEFAULT_RATE = 220;

const buildInitialRates = (): Record<string, BaseRateRecord> => {
    const map: Record<string, BaseRateRecord> = {};
    const today = new Date();

    for (let offset = 0; offset < 120; offset += 1) {
        const targetDate = new Date(today);
        targetDate.setDate(today.getDate() + offset);

        let rate = DEFAULT_RATE;
        const month = targetDate.getMonth();
        if (month === 5 || month === 6 || month === 7) {
            rate += 45;
        }
        if (targetDate.getDay() === 5 || targetDate.getDay() === 6) {
            rate += 25;
        }

        const effectiveDate = formatISODate(targetDate);
        map[effectiveDate] = {
            effectiveDate,
            rate,
            createdBy: 'system',
            createdOn: todayIsoString(),
        };
    }

    return map;
};

export const BASE_RATE_SCHEDULE = buildInitialRates();

export const MAX_BASE_RATE = 800;
export const MIN_BASE_RATE = 89;


