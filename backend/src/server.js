import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import { PrismaClient } from '@prisma/client';
import { createApp } from './app.js';

const port = Number(process.env.PORT) || 4100;
createApp(new PrismaClient(), { express, cors }).listen(port, () => console.log(`Touch POS API on http://localhost:${port}`));
