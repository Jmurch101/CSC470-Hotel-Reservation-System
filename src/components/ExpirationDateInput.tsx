import React, { useState, useEffect } from 'react';

interface ExpirationDateInputProps {
    id: string;
    label: string;
    value: string; // Format: MM-YYYY
    onChange: (value: string) => void;
    required?: boolean;
}

export const ExpirationDateInput: React.FC<ExpirationDateInputProps> = ({
    id,
    label,
    value,
    onChange,
    required = false,
}) => {
    const currentDate = new Date();
    const currentYear = currentDate.getFullYear();

    // Parse current value - handle empty or incomplete values
    const parseValue = (val: string): { month: string; year: string } => {
        if (val && val.includes('-')) {
            const parts = val.split('-');
            return {
                month: parts[0] || '',
                year: parts[1] || '',
            };
        }
        return { month: '', year: '' };
    };

    const { month: initialMonth, year: initialYear } = parseValue(value);
    const [monthValue, setMonthValue] = useState(initialMonth);
    const [yearValue, setYearValue] = useState(initialYear);

    // Sync with external value changes
    useEffect(() => {
        const parsed = parseValue(value);
        setMonthValue(parsed.month);
        setYearValue(parsed.year);
    }, [value]);

    const handleMonthChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
        const newMonth = event.target.value;
        setMonthValue(newMonth);
        
        // Update parent only when both month and year are selected
        if (newMonth && yearValue) {
            onChange(`${newMonth}-${yearValue}`);
        } else if (!newMonth && !yearValue) {
            // Both cleared
            onChange('');
        }
        // If only one is selected, don't update parent yet (wait for both)
    };

    const handleYearChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
        const newYear = event.target.value;
        setYearValue(newYear);
        
        // Update parent only when both month and year are selected
        if (monthValue && newYear) {
            onChange(`${monthValue}-${newYear}`);
        } else if (!monthValue && !newYear) {
            // Both cleared
            onChange('');
        }
        // If only one is selected, don't update parent yet (wait for both)
    };

    // Generate years for next 10 years
    const years: number[] = [];
    for (let i = 0; i <= 10; i++) {
        years.push(currentYear + i);
    }

    // Generate months 1-12
    const months = Array.from({ length: 12 }, (_, i) => i + 1);

    const getMonthName = (month: number): string => {
        const date = new Date(2000, month - 1, 1);
        return date.toLocaleString('en-US', { month: 'short' });
    };

    return (
        <div className="form-group">
            <label htmlFor={id}>{label} {required && '*'}</label>
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                <select
                    id={`${id}-month`}
                    value={monthValue || ''}
                    onChange={handleMonthChange}
                    style={{
                        flex: 1,
                        background: 'var(--input-bg)',
                        border: '1px solid #c8bca9',
                        borderRadius: 'var(--border-radius-input)',
                        padding: '0.5rem 0.75rem',
                        color: 'var(--input-text-color)',
                        fontFamily: 'var(--font-body)',
                        fontSize: '0.95rem',
                    }}
                >
                    <option value="">Month</option>
                    {months.map(month => (
                        <option key={month} value={String(month).padStart(2, '0')}>
                            {getMonthName(month)} ({String(month).padStart(2, '0')})
                        </option>
                    ))}
                </select>
                <select
                    id={`${id}-year`}
                    value={yearValue || ''}
                    onChange={handleYearChange}
                    style={{
                        flex: 1,
                        background: 'var(--input-bg)',
                        border: '1px solid #c8bca9',
                        borderRadius: 'var(--border-radius-input)',
                        padding: '0.5rem 0.75rem',
                        color: 'var(--input-text-color)',
                        fontFamily: 'var(--font-body)',
                        fontSize: '0.95rem',
                    }}
                >
                    <option value="">Year</option>
                    {years.map(year => (
                        <option key={year} value={year.toString()}>
                            {year}
                        </option>
                    ))}
                </select>
            </div>
            {value && (
                <div style={{
                    fontSize: '0.75rem',
                    color: 'rgba(243, 233, 210, 0.7)',
                    marginTop: '0.25rem',
                    marginLeft: '0.5rem'
                }}>
                    Selected: {value}
                </div>
            )}
        </div>
    );
};

