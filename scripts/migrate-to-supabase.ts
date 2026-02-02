import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';

// Load env variables
dotenv.config({ path: '.env.local' });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

if (!supabaseUrl || !supabaseAnonKey) {
    console.error('Missing Supabase credentials in .env.local');
    process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseAnonKey);

async function migrate() {
    console.log('🚀 Starting migration to Supabase...');

    // 1. Migrate Users
    const usersPath = path.join(process.cwd(), 'data/users.json');
    if (fs.existsSync(usersPath)) {
        const users = JSON.parse(fs.readFileSync(usersPath, 'utf8'));
        console.log(`👥 Migrating ${users.length} users...`);

        for (const user of users) {
            const { error } = await supabase
                .from('users')
                .upsert({
                    email: user.email,
                    name: user.name
                }, { onConflict: 'email' });

            if (error) console.error(`Error migrating user ${user.email}:`, error.message);
        }
    }

    // 2. Migrate Bookings
    const seatsPath = path.join(process.cwd(), 'data/seats.json');
    if (fs.existsSync(seatsPath)) {
        const seatsData = JSON.parse(fs.readFileSync(seatsPath, 'utf8'));
        let bookingCount = 0;

        console.log('🪑 Migrating seat bookings...');

        for (const seat of seatsData) {
            for (const b of seat.bookings) {
                // Find the user ID from Supabase for this email (assuming we just migrated them)
                const { data: userData } = await supabase
                    .from('users')
                    .select('id')
                    .eq('email', b.email || '') // Using email as reference if available
                    .single();

                const { error } = await supabase
                    .from('bookings')
                    .insert({
                        seat_id: seat.id,
                        user_id: userData?.id,
                        user_name: b.userName || 'Unknown',
                        date: b.date,
                        start_time: b.startTime || '09:00 AM',
                        end_time: b.endTime || '06:00 PM'
                    });

                if (error) {
                    // If user_id fails, try without it (anonymous)
                    await supabase.from('bookings').insert({
                        seat_id: seat.id,
                        user_name: b.userName || 'Unknown',
                        date: b.date,
                        start_time: b.startTime || '09:00 AM',
                        end_time: b.endTime || '06:00 PM'
                    });
                }
                bookingCount++;
            }
        }
        console.log(`✅ Migrated ${bookingCount} bookings.`);
    }

    console.log('🎉 Migration complete!');
}

migrate();
