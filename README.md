# File Uploader

An Express file uploader app with username/password authentication, folder organization, PostgreSQL metadata storage through Prisma, and file storage through Supabase Storage's S3-compatible API.

## Features

- Sign up and log in with Passport local authentication
- Upload files from the browser
- Store file metadata in PostgreSQL
- Store file contents in Supabase Storage
- View uploaded files
- Download uploaded files
- Create folders and assign files to folders

## Tech Stack

- Node.js
- Express
- EJS
- Passport
- Prisma
- PostgreSQL
- Multer
- Supabase Storage S3 API

## Prerequisites

- Node.js
- npm
- A PostgreSQL database
- A Supabase Storage bucket
- Supabase Storage S3 access keys

## Environment Variables

Create a `.env` file in the project root.

```env
DATABASE_URL="postgresql://USER:PASSWORD@HOST:PORT/DATABASE"
SESSION_SECRET="replace-with-a-random-secret"

ACCESS_KEY_ID="your-supabase-storage-access-key-id"
SECRET_ACCESS_KEY="your-supabase-storage-secret-access-key"

SUPABASE_STORAGE_BUCKET="files"
SUPABASE_STORAGE_REGION="us-east-1"
SUPABASE_STORAGE_ENDPOINT="https://hjbqaieoppuxbaihdipj.storage.supabase.co/storage/v1/s3"
```

Notes:
- `SUPABASE_STORAGE_BUCKET` defaults to `files` if omitted.
- `SUPABASE_STORAGE_REGION` defaults to `us-east-1` if omitted.
- The S3 access keys must stay server-side. Do not expose them in browser code.

## Install

```bash
npm install
```

## Database Setup

Generate the Prisma client:

```bash
npm exec prisma generate
```

Apply the existing migrations:

```bash
npm exec prisma migrate deploy
```

For local development where you want Prisma to apply migrations interactively, you can use:

```bash
npm exec prisma migrate dev
```

## Supabase Storage Setup

1. Create a Supabase Storage bucket.
2. Name it `files`, or set `SUPABASE_STORAGE_BUCKET` to the bucket name you choose.
3. Enable the S3 protocol in Supabase Storage settings.
4. Generate S3 access keys.
5. Put the access key and secret key in `.env` as `ACCESS_KEY_ID` and `SECRET_ACCESS_KEY`.

## Run Locally

Start the development server:

```bash
npm run dev
```

Or start without nodemon:

```bash
npm start
```

The app runs at:

```text
http://localhost:3001
```

You can override the port with:

```env
PORT=3000
```

## Project Structure

```text
app.js                  Express app setup
routes/router.js         App routes
controllers/             Route handlers
config/                  Prisma, Passport, Multer, and Supabase Storage config
middleware/              Authentication middleware
views/                   EJS templates
prisma/                  Prisma schema and migrations
```

## Common Commands

```bash
npm run dev
npm start
npm exec prisma generate
npm exec prisma migrate dev
npm exec prisma migrate deploy
```

## Notes

Uploaded file contents are stored in Supabase Storage. The database stores metadata such as the original filename, MIME type, size, owner, folder, and Supabase object key.

Files uploaded before the Supabase Storage integration may still point to old local paths and will not download unless they are migrated into Supabase Storage.
