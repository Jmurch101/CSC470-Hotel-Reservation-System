import React, { useState, useEffect } from 'react';
import { toIsoDate, formatUsDateFromIso } from '../utils/dates';

interface DateInputProps {
    id: string;
    label: string;
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    required?: boolean;
    minDate?: string; // ISO date string (YYYY-MM-DD) for minimum selectable date
}

export const DateInput: React.FC<DateInputProps> = ({
    id,
    label,
    value,
    onChange,
    placeholder = 'MM-DD-YYYY',
    required = false,
    minDate,
}) => {
    const [inputValue, setInputValue] = useState(value);
    
    // Sync with external value changes
    useEffect(() => {
        setInputValue(value);
    }, [value]);

    const handlePickerChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        const newValue = event.target.value;
        if (newValue) {
            // Convert YYYY-MM-DD to MM-DD-YYYY
            const [year, month, day] = newValue.split('-');
            const usFormat = `${month}-${day}-${year}`;
            setInputValue(usFormat);
            onChange(usFormat);
        } else {
            setInputValue('');
            onChange('');
        }
    };

    const getPickerValue = (): string => {
        if (!inputValue) return '';
        // Try to convert MM-DD-YYYY to YYYY-MM-DD for date picker
        const result = toIsoDate(inputValue);
        if (result.ok && result.isoDate) {
            return result.isoDate;
        }
        return '';
    };

    return (
        <div className="form-group">
            <label htmlFor={id}>{label} {required && '*'}</label>
            <input
                id={id}
                type="date"
                value={getPickerValue()}
                onChange={handlePickerChange}
                min={minDate}
                style={{ width: '100%' }}
                required={required}
            />
        </div>
    );
};

