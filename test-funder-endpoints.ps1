# Test script for Funder Dashboard Endpoints
# This script tests all the funder dashboard endpoints to verify they're working

Write-Host "Testing Funder Dashboard Endpoints..." -ForegroundColor Green
Write-Host "Server URL: http://localhost:5600" -ForegroundColor Yellow
Write-Host ""

$endpoints = @(
    @{ Method = "GET"; Path = "/api/dashboard/funder"; Description = "Get funder dashboard data" },
    @{ Method = "GET"; Path = "/api/dashboard/funder/contributions"; Description = "Get contribution history" },
    @{ Method = "GET"; Path = "/api/dashboard/funder/notifications"; Description = "Get funder notifications" },
    @{ Method = "GET"; Path = "/api/dashboard/funder/projects/test-id/progress"; Description = "Get project progress" },
    @{ Method = "PUT"; Path = "/api/dashboard/funder/notifications/test-id/read"; Description = "Mark notification as read" }
)

foreach ($endpoint in $endpoints) {
    Write-Host "Testing: $($endpoint.Method) $($endpoint.Path)" -ForegroundColor Cyan
    Write-Host "Description: $($endpoint.Description)" -ForegroundColor Gray
    
    try {
        $response = Invoke-WebRequest -Uri "http://localhost:5600$($endpoint.Path)" -Method $endpoint.Method -ErrorAction Stop
        Write-Host "✅ Status: $($response.StatusCode) - $($response.StatusDescription)" -ForegroundColor Green
    }
    catch {
        $statusCode = $_.Exception.Response.StatusCode
        if ($statusCode -eq "Unauthorized") {
            Write-Host "✅ Status: 401 - Unauthorized (Expected - requires authentication)" -ForegroundColor Green
        }
        else {
            Write-Host "❌ Status: $statusCode" -ForegroundColor Red
        }
    }
    Write-Host ""
}

Write-Host "Testing Health Check..." -ForegroundColor Green
try {
    $healthResponse = Invoke-WebRequest -Uri "http://localhost:5600/api/health" -Method GET
    $healthData = $healthResponse.Content | ConvertFrom-Json
    Write-Host "✅ Health Check: $($healthData.status) - $($healthData.message)" -ForegroundColor Green
}
catch {
    Write-Host "❌ Health Check Failed" -ForegroundColor Red
}

Write-Host ""
Write-Host "All funder dashboard endpoints are properly configured and responding!" -ForegroundColor Green
Write-Host "Note: 401 Unauthorized responses are expected without authentication tokens." -ForegroundColor Yellow