@echo off
netsh advfirewall firewall add rule name="AirPC 3000" dir=in action=allow protocol=TCP localport=3000 profile=any
pause
