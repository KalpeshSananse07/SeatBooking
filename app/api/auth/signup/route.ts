import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';

const usersFilePath = path.join(process.cwd(), 'data/users.json');

export async function POST(request: Request) {
    try {
        const { email, name } = await request.json();

        if (!fs.existsSync(path.dirname(usersFilePath))) {
            fs.mkdirSync(path.dirname(usersFilePath), { recursive: true });
        }

        let users = [];
        if (fs.existsSync(usersFilePath)) {
            users = JSON.parse(fs.readFileSync(usersFilePath, 'utf8'));
        }

        if (users.find((u: any) => u.email === email)) {
            return NextResponse.json({ message: 'User already exists' }, { status: 400 });
        }

        const newUser = { id: uuidv4(), name, email };
        users.push(newUser);

        fs.writeFileSync(usersFilePath, JSON.stringify(users, null, 2));

        return NextResponse.json({ user: newUser });
    } catch (e) {
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}
