import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export async function POST(request: Request) {
    try {
        const { email, name } = await request.json();

        // Check if user already exists
        const { data: existingUser, error: queryError } = await supabase
            .from('users')
            .select('*')
            .eq('email', email)
            .single();

        if (existingUser) {
            return NextResponse.json({ message: 'User already exists' }, { status: 400 });
        }

        // Insert new user
        const { data: newUser, error: insertError } = await supabase
            .from('users')
            .insert([{ email, name }])
            .select()
            .single();

        if (insertError) throw insertError;

        return NextResponse.json({ user: newUser });
    } catch (e: any) {
        console.error('Signup error:', e);
        return NextResponse.json({ message: e.message || 'Internal server error' }, { status: 500 });
    }
}
