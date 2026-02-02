import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export async function POST(request: Request) {
    try {
        const { email, name } = await request.json();

        const { data: user, error } = await supabase
            .from('users')
            .select('*')
            .eq('email', email)
            .eq('name', name)
            .single();

        if (error || !user) {
            return NextResponse.json({ message: 'Invalid credentials' }, { status: 401 });
        }

        return NextResponse.json({ user });
    } catch (e: any) {
        console.error('Login error:', e);
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}
