# BharatpayIntegration


fetching attendance from biostart datdabae and pushing to external api 


api details

POST
Add Attendance Punches
https://{{subdomain}}.darwinbox.in/AttendancePunchesApi


AUTHORIZATION
Basic Auth
Username
<username>

Password
<password>

HEADERS
Content-Type:application/json

2. api format

{
    "api_key": "b78cwr481404n8cbxn0478nxr4tc0b23t6c780t4cb780230",
    "attendance": {
        "E001": [
            {
                "id": "1234",
                "timestamp": "2018-02-28 09:00:00",
                "machineid": "101",
                "status": 1
            },
            {
                "id": "5678",
                "timestamp": "2018-02-28 18:00:00",
                "machineid": "101",
                "status": 2
            }
        ],
        "E002": [
            {
                "id": "9101",
                "timestamp": "2018-02-09 09:31:00",
                "machineid": "101",
                "status": 1
            },
            {
                "id": "1112",
                "timestamp": "2018-02-09 16:32:12",
                "machineid": "101",
                "status": 2
            },
            {
                "id": "1718",
                "timestamp": "2018-02-09 18:03:00",
                "machineid": "101",
                "status": 1
            }
        ],
        "E003": [
            {
                "id": "1314",
                "timestamp": "2018-02-09 09:00:00",
                "machineid": "101",
                "status": 1
            },
            {
                "id": "1516",
                "timestamp": "2018-02-09 18:00:00",
                "machineid": "101",
                "status": 2
            }
        ]
    }
}