import React from 'react';

interface SeatProps {
    id: number;
    status: 'available' | 'booked' | 'locked';
    bookedBy: string | null;
    bookedUserName?: string | null;
    startTime?: string | null;
    endTime?: string | null;
    lockedBy: string | null;
    onToggle: () => void;
    disabled?: boolean;
    isMyLock?: boolean;
    isSelected?: boolean;
}

export default function Seat({ id, status, bookedBy, bookedUserName, startTime, endTime, onToggle, disabled, isSelected, isMyLock }: SeatProps) {
    const isBooked = status === 'booked';
    const isLocked = status === 'locked';
    const isAvailable = status === 'available';
    const displayName = isBooked ? (bookedUserName || 'Booked') : (isLocked ? (isMyLock ? 'Locked' : 'Locked') : 'Open');

    return (
        <button
            onClick={onToggle}
            disabled={disabled}
            className={`
                relative group flex flex-col items-center justify-center
                w-full aspect-[4/5] rounded-xl transition-all duration-300
                ${isBooked
                    ? 'bg-red-500/20 border-red-500/50 hover:bg-red-500/30'
                    : isLocked
                        ? 'bg-amber-500/20 border-amber-500/50 hover:bg-amber-500/30'
                        : isSelected
                            ? 'bg-cyan-500/40 border-cyan-400 ring-4 ring-cyan-500/20 scale-105 shadow-[0_0_20px_rgba(34,211,238,0.4)]'
                            : 'bg-emerald-500/20 border-emerald-500/50 hover:bg-emerald-500/30 hover:shadow-[0_0_15px_rgba(16,185,129,0.4)]'
                }
                border backdrop-blur-md
                ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer active:scale-95'}
            `}
        >
            <div className={`text-base sm:text-lg font-bold ${isBooked ? 'text-red-200' : isLocked ? 'text-amber-200' : isSelected ? 'text-cyan-100' : 'text-emerald-200'}`}>
                {id}
            </div>
            <div className="text-[8px] sm:text-[10px] mt-1 font-medium text-white/70 truncate max-w-[90%] px-1">
                {isMyLock ? 'YOURS' : displayName}
            </div>
            {isBooked && startTime && endTime && (
                <div className="flex flex-col items-center mt-0.5 w-full overflow-hidden">
                    <div className="text-[6px] sm:text-[7px] text-white/40 font-mono leading-none truncate w-full text-center">
                        {startTime}
                    </div>
                    <div className="text-[5px] text-white/20 -my-0.5">▼</div>
                    <div className="text-[6px] sm:text-[7px] text-white/40 font-mono leading-none truncate w-full text-center">
                        {endTime}
                    </div>
                </div>
            )}

            {/* Status Indicator */}
            <div className={`
                absolute -top-1 -right-1 w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full
                ${isBooked
                    ? 'bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.6)]'
                    : isLocked
                        ? 'bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.6)] animate-pulse'
                        : isSelected
                            ? 'bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.8)]'
                            : 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.6)]'}
            `} />
        </button>
    );
}
