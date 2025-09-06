# Crowdfunding Backend API

A Node.js/Express.js backend API for a crowdfunding platform with Supabase integration.

## Features

- User authentication and authorization
- Project management (CRUD operations)
- Funding transactions
- Creator and funder dashboards
- File upload for project media
- Search and filtering functionality
- Notification system

## Tech Stack

- **Runtime**: Node.js with TypeScript
- **Framework**: Express.js
- **Database**: Supabase (PostgreSQL)
- **Authentication**: Supabase Auth
- **File Storage**: Supabase Storage
- **Testing**: Jest with Supertest

## Getting Started

### Prerequisites

- Node.js (v18 or higher)
- npm or yarn
- Supabase account and project

### Installation

1. Clone the repository and navigate to the backend directory:
```bash
cd backend
```

2. Install dependencies:
```bash
npm install
```

3. Set up environment variables:
```bash
cp .env.example .env
```
Edit the `.env` file with your Supabase credentials and other configuration values.

4. Build the project:
```bash
npm run build
```

5. Start the development server:
```bash
npm run dev
```

The server will start on `http://localhost:3001` (or the port specified in your `.env` file).

## Available Scripts

- `npm run dev` - Start development server with hot reload
- `npm run build` - Build the TypeScript project
- `npm start` - Start the production server
- `npm test` - Run tests
- `npm run test:watch` - Run tests in watch mode
- `npm run test:coverage` - Run tests with coverage report
- `npm run lint` - Run ESLint
- `npm run lint:fix` - Run ESLint with auto-fix
- `npm run clean` - Clean build directory

## API Endpoints

### Authentication
- `POST /api/auth/register` - User registration
- `POST /api/auth/login` - User login
- `POST /api/auth/logout` - User logout
- `GET /api/auth/profile` - Get user profile
- `PUT /api/auth/profile` - Update user profile

### Projects
- `GET /api/projects` - List projects with pagination and filters
- `GET /api/projects/:id` - Get project details
- `POST /api/projects` - Create new project (creators only)
- `PUT /api/projects/:id` - Update project (creator only)
- `DELETE /api/projects/:id` - Delete project (creator only)
- `POST /api/projects/:id/media` - Upload project media

### Funding
- `POST /api/funding/projects/:id/fund` - Fund a project
- `GET /api/funding/projects/:id/funders` - Get project funders
- `GET /api/funding/user/contributions` - Get user's funding history

### Dashboard
- `GET /api/dashboard/creator` - Creator dashboard data
- `GET /api/dashboard/funder` - Funder dashboard data
- `GET /api/dashboard/notifications` - User notifications

## Project Structure

```
backend/
├── src/
│   ├── controllers/     # Request handlers
│   ├── services/        # Business logic
│   ├── models/          # Data models and interfaces
│   ├── routes/          # API route definitions
│   ├── middleware/      # Custom middleware
│   ├── config/          # Configuration files
│   ├── utils/           # Utility functions
│   ├── test/            # Test setup and utilities
│   └── app.ts           # Main application file
├── dist/                # Compiled JavaScript (generated)
├── coverage/            # Test coverage reports (generated)
├── package.json
├── tsconfig.json
├── jest.config.js
├── .eslintrc.js
└── README.md
```

## Environment Variables

See `.env.example` for all required environment variables.

## Testing

Run the test suite:
```bash
npm test
```

Run tests with coverage:
```bash
npm run test:coverage
```

## Contributing

1. Follow the existing code style and conventions
2. Write tests for new features
3. Update documentation as needed
4. Run linting and tests before committing

## License

MIT