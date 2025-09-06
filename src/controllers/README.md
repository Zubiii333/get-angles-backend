# Controllers

This directory contains the API controllers for the crowdfunding backend.

## Auth Controller

The `authController.ts` handles all user authentication and profile management endpoints.

### Endpoints

#### POST /api/auth/register
Register a new user account.

**Request Body:**
```json
{
  "email": "user@example.com",
  "password": "SecurePassword123",
  "fullName": "John Doe",
  "userType": "creator", // "creator", "funder", or "both"
  "bio": "Optional bio text"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "user": {
      "id": "uuid",
      "email": "user@example.com",
      "fullName": "John Doe",
      "userType": "creator",
      "bio": "Optional bio text"
    },
    "message": "User registered successfully"
  },
  "timestamp": "2024-01-01T00:00:00.000Z"
}
```

#### POST /api/auth/login
Authenticate user and return access tokens.

**Request Body:**
```json
{
  "email": "user@example.com",
  "password": "SecurePassword123"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "user": {
      "id": "uuid",
      "email": "user@example.com",
      "fullName": "John Doe",
      "userType": "creator",
      "bio": "Optional bio text",
      "createdAt": "2024-01-01T00:00:00.000Z",
      "updatedAt": "2024-01-01T00:00:00.000Z"
    },
    "accessToken": "jwt-token",
    "refreshToken": "refresh-token",
    "expiresAt": 1234567890,
    "message": "Login successful"
  },
  "timestamp": "2024-01-01T00:00:00.000Z"
}
```

#### POST /api/auth/logout
Logout user and invalidate session.

**Headers:**
```
Authorization: Bearer <access-token>
```

**Response:**
```json
{
  "success": true,
  "data": {
    "message": "Logout successful"
  },
  "timestamp": "2024-01-01T00:00:00.000Z"
}
```

#### GET /api/auth/profile
Get current user profile.

**Headers:**
```
Authorization: Bearer <access-token>
```

**Response:**
```json
{
  "success": true,
  "data": {
    "user": {
      "id": "uuid",
      "email": "user@example.com",
      "fullName": "John Doe",
      "userType": "creator",
      "bio": "Optional bio text",
      "createdAt": "2024-01-01T00:00:00.000Z",
      "updatedAt": "2024-01-01T00:00:00.000Z"
    }
  },
  "timestamp": "2024-01-01T00:00:00.000Z"
}
```

#### PUT /api/auth/profile
Update user profile.

**Headers:**
```
Authorization: Bearer <access-token>
```

**Request Body:**
```json
{
  "fullName": "Updated Name",
  "avatarUrl": "https://example.com/avatar.jpg",
  "userType": "both",
  "bio": "Updated bio text"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "user": {
      "id": "uuid",
      "email": "user@example.com",
      "fullName": "Updated Name",
      "avatarUrl": "https://example.com/avatar.jpg",
      "userType": "both",
      "bio": "Updated bio text",
      "createdAt": "2024-01-01T00:00:00.000Z",
      "updatedAt": "2024-01-01T00:00:00.000Z"
    },
    "message": "Profile updated successfully"
  },
  "timestamp": "2024-01-01T00:00:00.000Z"
}
```

### Error Responses

All endpoints return consistent error responses:

```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Human readable error message",
    "details": "Additional error details or validation errors"
  },
  "timestamp": "2024-01-01T00:00:00.000Z"
}
```

### Rate Limiting

- Auth endpoints (login/register): 10 requests per 15 minutes per IP
- General endpoints: 1000 requests per 15 minutes per IP

### Validation

All endpoints include comprehensive input validation:
- Email format validation
- Password strength requirements (8+ chars, uppercase, lowercase, number)
- User type validation (creator, funder, both)
- URL format validation for avatar URLs
- String length limits for text fields