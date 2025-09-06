# Authentication and Authorization Middleware

This directory contains middleware for handling authentication, authorization, and rate limiting in the crowdfunding backend API.

## Authentication Middleware (`auth.ts`)

### `authenticateToken`
Validates JWT tokens from Supabase Auth and attaches user information to the request object.

```typescript
import { authenticateToken } from './middleware/auth';

app.get('/protected', authenticateToken, (req, res) => {
  // req.user is now available with user information
  res.json({ user: req.user });
});
```

### `optionalAuth`
Similar to `authenticateToken` but doesn't fail if no token is provided. Useful for endpoints that work for both authenticated and anonymous users.

```typescript
import { optionalAuth } from './middleware/auth';

app.get('/projects', optionalAuth, (req, res) => {
  // req.user may or may not be present
  const isAuthenticated = !!req.user;
  // ... handle accordingly
});
```

### Authorization Middleware

#### `requireAuth`
Ensures user is authenticated (any role).

#### `requireCreator`
Ensures user is authenticated and has creator role or both roles.

#### `requireFunder`
Ensures user is authenticated and has funder role or both roles.

#### `requireProjectOwnership`
Ensures user owns the project specified in the route parameter.

```typescript
import { requireCreator, requireProjectOwnership } from './middleware/auth';

// Only creators can create projects
app.post('/projects', requireCreator, createProject);

// Only project owners can update their projects
app.put('/projects/:id', requireProjectOwnership, updateProject);
```

## Rate Limiting Middleware (`rateLimiting.ts`)

### Available Rate Limiters

- `generalRateLimit`: 1000 requests per 15 minutes (general API usage)
- `authRateLimit`: 10 requests per 15 minutes (login/register)
- `projectCreationRateLimit`: 5 requests per hour (project creation)
- `fundingRateLimit`: 10 requests per 5 minutes (funding attempts)
- `uploadRateLimit`: 20 requests per 15 minutes (file uploads)
- `searchRateLimit`: 30 requests per minute (search requests)
- `passwordResetRateLimit`: 3 requests per hour (password reset)

### Usage Example

```typescript
import { authRateLimit, projectCreationRateLimit } from './middleware/rateLimiting';

// Apply auth rate limiting to authentication routes
app.post('/auth/login', authRateLimit, loginHandler);
app.post('/auth/register', authRateLimit, registerHandler);

// Apply project creation rate limiting
app.post('/projects', projectCreationRateLimit, createProjectHandler);
```

### Custom Rate Limiter

```typescript
import { createCustomRateLimit } from './middleware/rateLimiting';

const customLimit = createCustomRateLimit({
  windowMs: 60000, // 1 minute
  max: 10, // 10 requests per minute
  message: 'Custom rate limit exceeded',
  errorCode: 'CUSTOM_RATE_LIMIT'
});

app.use('/api/custom', customLimit);
```

## User Object Structure

When authentication middleware is applied, the `req.user` object contains:

```typescript
interface User {
  id: string;                                    // Supabase user ID
  email: string;                                 // User email
  userType?: 'creator' | 'funder' | 'both';     // User role
  aud: string;                                   // Audience claim
  role?: string;                                 // Supabase role
}
```

## Error Response Format

All middleware uses consistent error response format:

```typescript
{
  success: false,
  error: {
    code: string,      // Error code (e.g., 'AUTHENTICATION_REQUIRED')
    message: string,   // Human-readable message
    details?: any      // Additional error details
  },
  timestamp: string    // ISO timestamp
}
```

## Testing

Tests are available in the `src/test/middleware/` directory:
- `auth.test.ts`: Tests for authentication and authorization middleware
- `rateLimiting.test.ts`: Tests for rate limiting middleware

Run tests with:
```bash
npm test -- --testPathPattern=middleware
```