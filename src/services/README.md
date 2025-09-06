# Upload Service Documentation

## Overview

The upload service provides file upload functionality for project media (images and videos) with the following features:

- **File Type Validation**: Only allows specific image and video formats
- **Size Limits**: Enforces maximum file sizes for different media types
- **Image Optimization**: Automatically compresses and optimizes uploaded images
- **Secure Storage**: Files are stored locally with database URL tracking
- **File Management**: Provides utilities for deleting and managing uploaded files

## Supported File Types

### Images
- JPEG (.jpg, .jpeg)
- PNG (.png)
- WebP (.webp)
- Maximum size: 5MB

### Videos
- MP4 (.mp4)
- WebM (.webm)
- MOV (.mov)
- Maximum size: 50MB

## API Endpoints

### Upload Project Media
```
POST /api/projects/:id/media
```

**Headers:**
- `Authorization: Bearer <token>` (required)
- `Content-Type: multipart/form-data`

**Body:**
- `files`: Array of files to upload (max 10 files)

**Response:**
```json
{
  "success": true,
  "data": {
    "project": { /* updated project object */ },
    "uploadedFiles": [
      {
        "url": "/uploads/images/filename.jpg",
        "size": 1024,
        "mimetype": "image/jpeg"
      }
    ]
  }
}
```

### Delete Project Media
```
DELETE /api/projects/:id/media
```

**Headers:**
- `Authorization: Bearer <token>` (required)
- `Content-Type: application/json`

**Body:**
```json
{
  "mediaUrls": ["/uploads/images/filename.jpg"]
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "project": { /* updated project object */ },
    "deletedUrls": ["/uploads/images/filename.jpg"]
  }
}
```

## File Storage Structure

```
backend/
├── uploads/
│   ├── images/
│   │   └── [uuid].jpg
│   └── videos/
│       └── [uuid].mp4
```

## Security Features

- **Authentication Required**: All upload endpoints require valid JWT tokens
- **Project Ownership**: Users can only upload/delete media for their own projects
- **File Type Validation**: Only allowed file types are accepted
- **Size Limits**: Prevents oversized file uploads
- **Secure File Serving**: Static files are served with security checks
- **Path Traversal Protection**: Prevents directory traversal attacks

## Image Processing

Images are automatically processed using Sharp:
- **Resize**: Maximum dimensions of 1920x1080 (maintains aspect ratio)
- **Format**: Converted to JPEG for consistency
- **Quality**: 85% quality with progressive encoding
- **Optimization**: Reduces file size while maintaining quality

## Usage Examples

### Frontend Upload Example
```javascript
const formData = new FormData();
formData.append('files', imageFile);
formData.append('files', videoFile);

const response = await fetch(`/api/projects/${projectId}/media`, {
  method: 'POST',
  headers: {
    'Authorization': `Bearer ${token}`
  },
  body: formData
});
```

### Delete Media Example
```javascript
const response = await fetch(`/api/projects/${projectId}/media`, {
  method: 'DELETE',
  headers: {
    'Authorization': `Bearer ${token}`,
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    mediaUrls: ['/uploads/images/old-image.jpg']
  })
});
```

## Error Handling

Common error responses:

- `401 MISSING_TOKEN`: No authentication token provided
- `403 INSUFFICIENT_PERMISSIONS`: User doesn't own the project
- `400 NO_FILES_UPLOADED`: No files provided in upload request
- `400 FILE_TYPE_NOT_ALLOWED`: Unsupported file type
- `400 FILE_SIZE_EXCEEDED`: File exceeds size limits
- `404 PROJECT_NOT_FOUND`: Project doesn't exist
- `500 UPLOAD_FAILED`: Server error during upload

## Testing

The upload service includes comprehensive tests covering:
- File upload functionality
- File validation (type and size)
- File deletion
- API endpoint authentication
- Static file serving
- Security features

Run tests with:
```bash
npm test -- --testPathPattern=upload.test.ts
```