import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

const usersFilePath = path.join(process.cwd(), 'data/users.json');

export async function POST(request: Request) {
    try {
        const { email, name } = await request.json();

        if (!fs.existsSync(usersFilePath)) {
            return NextResponse.json({ message: 'User not found' }, { status: 404 });
        }

        const users = JSON.parse(fs.readFileSync(usersFilePath, 'utf8'));
        const user = users.find((u: any) => u.email === email && u.name === name);

        if (!user) {
            return NextResponse.json({ message: 'Invalid credentials' }, { status: 401 });
        }

        return NextResponse.json({ user });
    } catch (e) {
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}
