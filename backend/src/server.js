import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import { PrismaClient } from '@prisma/client';
import { createApp } from './app.js';

const jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret || jwtSecret.length < 16) {
  console.error('JWT_SECRET is missing or too short. Add a long random value to backend/.env (see .env.example).');
  process.exit(1);
}

const port = Number(process.env.PORT) || 4100;
createApp(new PrismaClient(), { express, cors, jwtSecret }).listen(port, () => console.log(`Nexora Point of Sale API on http://localhost:${port}`));
