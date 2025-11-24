import { ReservationRecord } from '../types';
import { formatISODate, todayIsoString } from '../utils/dates';

type CustomReservationConfig = {
    reservationId: string;
    reservationType: ReservationRecord['reservationType'];
    arrivalOffsetDays: number;
    numberOfDays: number;
    status: ReservationRecord['status'];
    statusLabel: string;
    amountPaid: number;
    guestName: string;
    hasCard?: boolean;
    guestComments?: string;
    baseRate?: number;
};

const buildInitialReservations = (): ReservationRecord[] => {
    const today = new Date();
    const DAY_IN_MS = 24 * 60 * 60 * 1000;

    const createReservation = (index: number, type: ReservationRecord['reservationType']): ReservationRecord => {
        const arrival = new Date(today);
        arrival.setDate(arrival.getDate() + 7 + index * 3);
        const numberOfDays = 3 + (index % 3);
        const departure = new Date(arrival);
        departure.setDate(arrival.getDate() + numberOfDays);

        return {
            reservationId: (9000000 + index).toString(),
            confirmationCode: `OO-${String(1000 + index)}`,
            reservationType: type,
            numberOfDays,
            arrivalDate: formatISODate(arrival),
            departureDate: formatISODate(departure),
            guestName: `Guest ${index + 1}`,
            guestAddress: `${100 + index} Peach Street, Atlanta, GA 3030${index}`,
            guestPhone: `404-555-10${String(index).padStart(2, '0')}`,
            guestEmail: `guest${index + 1}@oasis.test`,
            guestComments: '',
            creditCardNumber: `41111111111${String(index).padStart(3, '0')}`,
            creditCardExpiration: '12-2026',
            creditCardType: 'Visa',
            baseRate: 215 + index * 5,
            totalAmountBilled: 800 + index * 40,
            amountPaid: 800 + index * 40,
            status: 'B',
            statusLabel: 'Booked',
            createdOn: todayIsoString(),
            createdBy: 'system',
        };
    };

    const buildCustomReservation = (config: CustomReservationConfig): ReservationRecord => {
        const arrival = new Date(today.getTime() + config.arrivalOffsetDays * DAY_IN_MS);
        const departure = new Date(arrival.getTime() + config.numberOfDays * DAY_IN_MS);
        const baseRate = config.baseRate ?? 275;
        const rateMultiplier =
            config.reservationType === 'Prepaid'
                ? 0.75
                : config.reservationType === 'SixtyDay'
                ? 0.85
                : config.reservationType === 'Incentive'
                ? 0.8
                : 1;
        const totalAmountBilled = Math.round(baseRate * config.numberOfDays * rateMultiplier * 100) / 100;
        const cardDetails = config.hasCard === false
            ? {}
            : {
                  creditCardNumber: `4999${config.reservationId.slice(-4)}`,
                  creditCardType: 'Visa',
                  creditCardExpiration: '12-2026',
              };

        return {
            reservationId: config.reservationId,
            confirmationCode: `OO-${config.reservationId.slice(-4)}`,
            reservationType: config.reservationType,
            numberOfDays: config.numberOfDays,
            arrivalDate: formatISODate(arrival),
            departureDate: formatISODate(departure),
            guestName: config.guestName,
            guestAddress: `${config.reservationId} Desert View Rd, Alice Springs, NT 0870`,
            guestPhone: `555-${config.reservationId.slice(-4)}`,
            guestEmail: `${config.guestName.toLowerCase().replace(/\\s+/g, '.')}.${config.reservationId}@oasis.test`,
            guestComments: config.guestComments ?? '',
            baseRate,
            totalAmountBilled,
            amountPaid: config.amountPaid,
            status: config.status,
            statusLabel: config.statusLabel,
            createdOn: todayIsoString(),
            createdBy: 'system',
            ...cardDetails,
        };
    };

    const entries: ReservationRecord[] = [];
    const types: ReservationRecord['reservationType'][] = ['Prepaid', 'SixtyDay', 'Conventional', 'Incentive'];

    for (let i = 0; i < 8; i += 1) {
        entries.push(createReservation(i, types[i % types.length]));
    }

    const customReservations: ReservationRecord[] = [
        buildCustomReservation({
            reservationId: '9600010',
            reservationType: 'SixtyDay',
            arrivalOffsetDays: 45,
            numberOfDays: 4,
            status: 'B',
            statusLabel: 'Booked - Payment Due',
            amountPaid: 0,
            guestName: 'Reminder Window',
            hasCard: false,
            guestComments: 'Needs 45-day payment reminder',
        }),
        buildCustomReservation({
            reservationId: '9600011',
            reservationType: 'SixtyDay',
            arrivalOffsetDays: -1,
            numberOfDays: 3,
            status: 'I',
            statusLabel: 'Checked In',
            amountPaid: 700,
            guestName: 'Already Arrived',
            hasCard: true,
            guestComments: 'Currently in-house guest',
        }),
        buildCustomReservation({
            reservationId: '9600012',
            reservationType: 'SixtyDay',
            arrivalOffsetDays: -1,
            numberOfDays: 3,
            status: 'B',
            statusLabel: 'Booked - Missed Arrival',
            amountPaid: 0,
            guestName: 'Missed Arrival',
            hasCard: false,
            guestComments: 'Missed first night check-in',
        }),
        buildCustomReservation({
            reservationId: '9600013',
            reservationType: 'SixtyDay',
            arrivalOffsetDays: 0,
            numberOfDays: 2,
            status: 'B',
            statusLabel: 'Arriving Today',
            amountPaid: 500,
            guestName: 'Arrives Today',
            hasCard: true,
            guestComments: 'Should check in today',
        }),
        // Sample no-shows from yesterday for verification
        buildCustomReservation({
            reservationId: '9600014',
            reservationType: 'Prepaid',
            arrivalOffsetDays: -1,
            numberOfDays: 3,
            status: 'N',
            statusLabel: 'No Show',
            amountPaid: 618.75, // Correct: 275 * 3 * 0.75 = 618.75
            guestName: 'Prepaid No-Show',
            hasCard: true,
            baseRate: 275,
        }),
        buildCustomReservation({
            reservationId: '9600015',
            reservationType: 'Conventional',
            arrivalOffsetDays: -1,
            numberOfDays: 4,
            status: 'N',
            statusLabel: 'No Show',
            amountPaid: 275, // Correct: First day's base rate
            guestName: 'Conventional No-Show',
            hasCard: true,
            baseRate: 275,
        }),
        buildCustomReservation({
            reservationId: '9600016',
            reservationType: 'Incentive',
            arrivalOffsetDays: -1,
            numberOfDays: 5,
            status: 'N',
            statusLabel: 'No Show',
            amountPaid: 280, // Correct: First day's base rate
            guestName: 'Incentive No-Show',
            hasCard: true,
            baseRate: 280,
        }),
        buildCustomReservation({
            reservationId: '9600017',
            reservationType: 'SixtyDay',
            arrivalOffsetDays: -1,
            numberOfDays: 3,
            status: 'N',
            statusLabel: 'No Show',
            amountPaid: 701.25, // Correct: Full amount (275 * 3 * 0.85 = 701.25) - has card, no-show
            guestName: '60-Day No-Show (With Card)',
            hasCard: true,
            baseRate: 275,
        }),
        buildCustomReservation({
            reservationId: '9600019',
            reservationType: 'SixtyDay',
            arrivalOffsetDays: -1,
            numberOfDays: 2,
            status: 'N',
            statusLabel: 'No Show',
            amountPaid: 0, // Correct: No credit card, no charge
            guestName: '60-Day No-Show (No Card)',
            hasCard: false,
            baseRate: 275,
        }),
        buildCustomReservation({
            reservationId: '9600018',
            reservationType: 'Prepaid',
            arrivalOffsetDays: -1,
            numberOfDays: 2,
            status: 'N',
            statusLabel: 'No Show',
            amountPaid: Math.round(275 * 2 * 0.75 * 100) / 100, // Full prepaid amount charged
            guestName: 'Prepaid No-Show (Wrong Amount)',
            hasCard: true,
            baseRate: 275,
        }),
        buildCustomReservation({
            reservationId: '9600020',
            reservationType: 'SixtyDay',
            arrivalOffsetDays: 20,
            numberOfDays: 4,
            status: 'B',
            statusLabel: 'Booked - Payment Missing',
            amountPaid: 0,
            guestName: 'SixtyDay Pending Payment',
            hasCard: true,
            baseRate: 260,
        }),
        buildCustomReservation({
            reservationId: '9600021',
            reservationType: 'SixtyDay',
            arrivalOffsetDays: -5,
            numberOfDays: 3,
            status: 'X',
            statusLabel: 'Cancelled - Unpaid 60-Day',
            amountPaid: 663, // Example canceled amount
            guestName: 'SixtyDay Auto Cancelled',
            hasCard: true,
            baseRate: 260,
        }),
        buildCustomReservation({
            reservationId: '9600022',
            reservationType: 'SixtyDay',
            arrivalOffsetDays: 45,
            numberOfDays: 3,
            status: 'B',
            statusLabel: '45-Day Reminder Needed',
            amountPaid: 0,
            guestName: 'SixtyDay Reminder Sample',
            hasCard: true,
            baseRate: 250,
        }),
        buildCustomReservation({
            reservationId: '9600023',
            reservationType: 'SixtyDay',
            arrivalOffsetDays: 12,
            numberOfDays: 4,
            status: 'B',
            statusLabel: 'Deposit Paid - Final Due',
            amountPaid: Math.round(0.85 * 4 * 250 * 100) / 100,
            guestName: 'SixtyDay Final Payment Sample',
            hasCard: true,
            baseRate: 250,
        }),
    ];

    return [...entries, ...customReservations];
};

export const INITIAL_RESERVATIONS = buildInitialReservations();


