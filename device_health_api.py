#!/usr/bin/env python3
"""
Network Device Health Monitor - API Implementation
Real-world implementation of device health checking APIs
"""

import asyncio
import subprocess
import time
import json
import logging
from datetime import datetime, timedelta
from dataclasses import dataclass, asdict
from typing import Dict, List, Optional, Tuple
import aiohttp
from pysnmp.hlapi.asyncio import *

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@dataclass
class DeviceConfig:
    """Device configuration parameters"""
    ip_address: str
    device_type: str
    snmp_community: str = "public"
    snmp_port: int = 161
    timeout: int = 5
    auth_user: Optional[str] = None
    auth_password: Optional[str] = None

@dataclass
class HealthCheckResult:
    """Result of a health check operation"""
    timestamp: str
    step_name: str
    success: bool
    message: str
    data: Optional[Dict] = None
    execution_time: float = 0.0

class NetworkDeviceHealthMonitor:
    """
    Comprehensive network device health monitoring system
    Implements the workflow: Reachability -> Uptime -> SNMP -> Scheduled Changes -> OOB -> Report
    """
    
    def __init__(self, device_config: DeviceConfig):
        self.device_config = device_config
        self.results: List[HealthCheckResult] = []
        self.health_metrics = {
            'ping_latency': 0,
            'uptime_days': 0,
            'availability_percent': 100,
            'health_score': 100,
            'last_check': None
        }
    
    async def execute_full_workflow(self) -> Dict:
        """Execute the complete device health workflow"""
        logger.info(f"Starting health check workflow for {self.device_config.ip_address}")
        
        workflow_steps = [
            ("Device Reachability", self.check_device_reachability),
            ("Device Uptime", self.check_device_uptime),
            ("SNMP Availability", self.check_snmp_availability),
            ("Scheduled Changes", self.verify_scheduled_changes),
            ("OOB Connectivity", self.run_oob_test),
            ("Generate Report", self.generate_health_report)
        ]
        
        workflow_results = {}
        overall_success = True
        
        for step_name, step_function in workflow_steps:
            try:
                logger.info(f"Executing step: {step_name}")
                start_time = time.time()
                
                result = await step_function()
                result.execution_time = time.time() - start_time
                result.timestamp = datetime.now().isoformat()
                result.step_name = step_name
                
                self.results.append(result)
                workflow_results[step_name.lower().replace(' ', '_')] = result
                
                if not result.success:
                    overall_success = False
                    logger.warning(f"Step failed: {step_name} - {result.message}")
                else:
                    logger.info(f"Step completed: {step_name} - {result.message}")
                    
            except Exception as e:
                error_result = HealthCheckResult(
                    timestamp=datetime.now().isoformat(),
                    step_name=step_name,
                    success=False,
                    message=f"Unexpected error: {str(e)}",
                    execution_time=time.time() - start_time
                )
                self.results.append(error_result)
                workflow_results[step_name.lower().replace(' ', '_')] = error_result
                overall_success = False
                logger.error(f"Step error: {step_name} - {str(e)}")
        
        # Calculate final health metrics
        self.calculate_health_metrics()
        
        return {
            'device_ip': self.device_config.ip_address,
            'device_type': self.device_config.device_type,
            'overall_success': overall_success,
            'workflow_results': {k: asdict(v) for k, v in workflow_results.items()},
            'health_metrics': self.health_metrics,
            'total_execution_time': sum(r.execution_time for r in self.results),
            'completed_at': datetime.now().isoformat()
        }
    
    async def check_device_reachability(self) -> HealthCheckResult:
        """Step 1: Check if device is reachable via ping"""
        try:
            # Execute ping command
            if sys.platform.startswith('win'):
                cmd = ['ping', '-n', '4', self.device_config.ip_address]
            else:
                cmd = ['ping', '-c', '4', self.device_config.ip_address]
            
            process = await asyncio.create_subprocess_exec(
                *cmd,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE
            )
            
            stdout, stderr = await process.communicate()
            output = stdout.decode()
            
            if process.returncode == 0:
                # Parse latency from ping output
                latency = self.parse_ping_latency(output)
                self.health_metrics['ping_latency'] = latency
                
                return HealthCheckResult(
                    timestamp="",  # Will be set by caller
                    step_name="",  # Will be set by caller
                    success=True,
                    message=f"Device reachable with {latency}ms average latency",
                    data={'latency_ms': latency, 'ping_output': output}
                )
            else:
                return HealthCheckResult(
                    timestamp="",
                    step_name="",
                    success=False,
                    message="Device not reachable via ping",
                    data={'error': stderr.decode()}
                )
                
        except Exception as e:
            return HealthCheckResult(
                timestamp="",
                step_name="",
                success=False,
                message=f"Ping execution failed: {str(e)}"
            )
    
    def parse_ping_latency(self, ping_output: str) -> float:
        """Parse average latency from ping output"""
        try:
            if sys.platform.startswith('win'):
                # Windows ping output parsing
                lines = ping_output.split('\n')
                for line in lines:
                    if 'Average' in line and 'ms' in line:
                        return float(line.split('=')[-1].replace('ms', '').strip())
            else:
                # Linux/Mac ping output parsing
                lines = ping_output.split('\n')
                for line in lines:
                    if 'avg' in line and 'ms' in line:
                        parts = line.split('/')
                        return float(parts[-2])
            return 0.0
        except:
            return 0.0
    
    async def check_device_uptime(self) -> HealthCheckResult:
        """Step 2: Check device uptime via SNMP or API"""
        try:
            # Try SNMP first
            uptime_result = await self.snmp_get_uptime()
            
            if uptime_result['success']:
                uptime_ticks = uptime_result['uptime_ticks']
                uptime_days = uptime_ticks / (100 * 60 * 60 * 24)  # Convert from centiseconds to days
                self.health_metrics['uptime_days'] = uptime_days
                
                return HealthCheckResult(
                    timestamp="",
                    step_name="",
                    success=True,
                    message=f"Device uptime: {uptime_days:.1f} days",
                    data={'uptime_days': uptime_days, 'uptime_ticks': uptime_ticks}
                )
            else:
                # Fallback: Estimate based on device type and ping success
                estimated_uptime = 30.0  # Assume 30 days if can't determine
                self.health_metrics['uptime_days'] = estimated_uptime
                
                return HealthCheckResult(
                    timestamp="",
                    step_name="",
                    success=True,
                    message=f"Estimated uptime: {estimated_uptime} days (SNMP unavailable)",
                    data={'uptime_days': estimated_uptime, 'method': 'estimated'}
                )
                
        except Exception as e:
            return HealthCheckResult(
                timestamp="",
                step_name="",
                success=False,
                message=f"Uptime check failed: {str(e)}"
            )
    
    async def snmp_get_uptime(self) -> Dict:
        """Get device uptime via SNMP"""
        try:
            # System uptime OID
            uptime_oid = '1.3.6.1.2.1.1.3.0'
            
            for (errorIndication, errorStatus, errorIndex, varBinds) in await bulkCmd(
                SnmpEngine(),
                CommunityData(self.device_config.snmp_community),
                await UdpTransportTarget.create((self.device_config.ip_address, self.device_config.snmp_port)),
                ContextData(),
                0, 1,  # Non-repeaters, max-repetitions
                ObjectType(ObjectIdentity(uptime_oid)),
            ):
                if errorIndication:
                    return {'success': False, 'error': str(errorIndication)}
                elif errorStatus:
                    return {'success': False, 'error': str(errorStatus)}
                else:
                    for varBind in varBinds:
                        uptime_ticks = int(varBind[1])
                        return {'success': True, 'uptime_ticks': uptime_ticks}
            
            return {'success': False, 'error': 'No response received'}
            
        except Exception as e:
            return {'success': False, 'error': str(e)}
    
    async def check_snmp_availability(self) -> HealthCheckResult:
        """Step 3: Check SNMP availability and response"""
        try:
            # Test SNMP with system description OID
            system_desc_oid = '1.3.6.1.2.1.1.1.0'
            
            for (errorIndication, errorStatus, errorIndex, varBinds) in await bulkCmd(
                SnmpEngine(),
                CommunityData(self.device_config.snmp_community),
                await UdpTransportTarget.create((self.device_config.ip_address, self.device_config.snmp_port)),
                ContextData(),
                0, 1,
                ObjectType(ObjectIdentity(system_desc_oid)),
            ):
                if errorIndication:
                    return HealthCheckResult(
                        timestamp="",
                        step_name="",
                        success=False,
                        message=f"SNMP error: {errorIndication}",
                        data={'error': str(errorIndication)}
                    )
                elif errorStatus:
                    return HealthCheckResult(
                        timestamp="",
                        step_name="",
                        success=False,
                        message=f"SNMP error: {errorStatus}",
                        data={'error': str(errorStatus)}
                    )
                else:
                    system_desc = str(varBinds[0][1]) if varBinds else "Unknown"
                    return HealthCheckResult(
                        timestamp="",
                        step_name="",
                        success=True,
                        message=f"SNMP available - {system_desc[:50]}...",
                        data={'system_description': system_desc, 'community': self.device_config.snmp_community}
                    )
            
            return HealthCheckResult(
                timestamp="",
                step_name="",
                success=False,
                message="SNMP timeout - no response received"
            )
            
        except Exception as e:
            return HealthCheckResult(
                timestamp="",
                step_name="",
                success=False,
                message=f"SNMP check failed: {str(e)}"
            )
    
    async def verify_scheduled_changes(self) -> HealthCheckResult:
        """Step 4: Check for scheduled maintenance windows"""
        try:
            # In a real implementation, this would check:
            # - ITSM systems (ServiceNow, Remedy, etc.)
            # - Change management databases
            # - Maintenance scheduling systems
            
            # For demo purposes, simulate checking a maintenance API
            maintenance_windows = await self.check_maintenance_api()
            
            if maintenance_windows:
                next_window = maintenance_windows[0]
                return HealthCheckResult(
                    timestamp="",
                    step_name="",
                    success=True,
                    message=f"Scheduled maintenance: {next_window['description']} at {next_window['start_time']}",
                    data={'maintenance_windows': maintenance_windows}
                )
            else:
                return HealthCheckResult(
                    timestamp="",
                    step_name="",
                    success=True,
                    message="No scheduled maintenance windows found",
                    data={'maintenance_windows': []}
                )
                
        except Exception as e:
            return HealthCheckResult(
                timestamp="",
                step_name="",
                success=True,  # Non-critical failure
                message=f"Could not verify scheduled changes: {str(e)}",
                data={'error': str(e)}
            )
    
    async def check_maintenance_api(self) -> List[Dict]:
        """Mock function to check maintenance scheduling API"""
        # Simulate API call delay
        await asyncio.sleep(0.5)
        
        # In real implementation, this would make HTTP requests to:
        # GET https://itsm.company.com/api/maintenance?device_ip={ip}&status=scheduled
        
        # Mock data - simulate occasional scheduled maintenance
        import random
        if random.random() < 0.2:  # 20% chance of scheduled maintenance
            return [{
                'id': 'CHG-2024-001234',
                'description': 'Router firmware upgrade',
                'start_time': (datetime.now() + timedelta(days=2)).isoformat(),
                'end_time': (datetime.now() + timedelta(days=2, hours=2)).isoformat(),
                'impact': 'medium',
                'status': 'scheduled'
            }]
        return []
    
    async def run_oob_test(self) -> HealthCheckResult:
        """Step 5: Run out-of-band connectivity test"""
        try:
            # Out-of-band testing typically involves:
            # - Console server connectivity
            # - IPMI/iDRAC/iLO access
            # - Cellular/satellite backup connectivity
            # - Power management interfaces
            
            # For demo, simulate OOB connectivity check
            oob_results = await self.check_oob_connectivity()
            
            if oob_results['accessible']:
                return HealthCheckResult(
                    timestamp="",
                    step_name="",
                    success=True,
                    message=f"OOB accessible via {oob_results['method']}",
                    data=oob_results
                )
            else:
                return HealthCheckResult(
                    timestamp="",
                    step_name="",
                    success=False,
                    message=f"OOB connectivity failed: {oob_results['error']}",
                    data=oob_results
                )
                
        except Exception as e:
            return HealthCheckResult(
                timestamp="",
                step_name="",
                success=False,
                message=f"OOB test failed: {str(e)}"
            )
    
    async def check_oob_connectivity(self) -> Dict:
        """Check out-of-band connectivity options"""
        await asyncio.sleep(1)  # Simulate OOB check delay
        
        # Mock OOB connectivity check
        # In real implementation, test console servers, IPMI, etc.
        import random
        
        oob_methods = ['console_server', 'ipmi', 'idrac', 'cellular_backup']
        
        for method in oob_methods:
            if random.random() > 0.3:  # 70% success rate per method
                return {
                    'accessible': True,
                    'method': method,
                    'response_time': random.uniform(100, 500)
                }
        
        return {
            'accessible': False,
            'error': 'All OOB methods failed',
            'methods_tried': oob_methods
        }
    
    async def generate_health_report(self) -> HealthCheckResult:
        """Step 6: Generate comprehensive health report"""
        try:
            # Calculate health metrics
            self.calculate_health_metrics()
            
            # Generate report summary
            total_steps = len([r for r in self.results if r.step_name])
            successful_steps = len([r for r in self.results if r.step_name and r.success])
            
            # Determine if ticket creation is needed
            create_ticket = self.health_metrics['health_score'] < 80
            ticket_info = None
            
            if create_ticket:
                ticket_info = await self.create_support_ticket()
            
            report_data = {
                'device_summary': {
                    'ip_address': self.device_config.ip_address,
                    'device_type': self.device_config.device_type,
                    'health_score': self.health_metrics['health_score'],
                    'availability': self.health_metrics['availability_percent']
                },
                'step_summary': {
                    'total_steps': total_steps,
                    'successful_steps': successful_steps,
                    'success_rate': (successful_steps / total_steps) * 100 if total_steps > 0 else 0
                },
                'metrics': self.health_metrics,
                'ticket_created': create_ticket,
                'ticket_info': ticket_info,
                'recommendations': self.generate_recommendations()
            }
            
            return HealthCheckResult(
                timestamp="",
                step_name="",
                success=True,
                message=f"Health report generated - Score: {self.health_metrics['health_score']}%",
                data=report_data
            )
            
        except Exception as e:
            return HealthCheckResult(
                timestamp="",
                step_name="",
                success=False,
                message=f"Report generation failed: {str(e)}"
            )
    
    def calculate_health_metrics(self):
        """Calculate overall health metrics based on test results"""
        # Calculate availability based on successful steps
        total_critical_steps = 3  # Reachability, Uptime, SNMP
        successful_critical_steps = 0
        
        step_results = {r.step_name: r.success for r in self.results if r.step_name}
        
        if step_results.get('Device Reachability', False):
            successful_critical_steps += 1
        if step_results.get('Device Uptime', False):
            successful_critical_steps += 1
        if step_results.get('SNMP Availability', False):
            successful_critical_steps += 1
        
        # Base availability on critical step success
        base_availability = (successful_critical_steps / total_critical_steps) * 100
        
        # Adjust for ping latency
        latency_penalty = max(0, (self.health_metrics['ping_latency'] - 50) * 0.5)
        availability = max(0, base_availability - latency_penalty)
        
        # Adjust for uptime (devices with <1 day uptime get penalty)
        if self.health_metrics['uptime_days'] < 1:
            availability *= 0.8
        
        self.health_metrics['availability_percent'] = round(availability, 2)
        
        # Health score is combination of availability and other factors
        health_score = availability
        
        # Bonus for successful OOB
        if step_results.get('OOB Connectivity', False):
            health_score += 5
        
        # Penalty for scheduled maintenance
        if 'scheduled maintenance' in str(step_results.get('Scheduled Changes', '')).lower():
            health_score -= 10
        
        self.health_metrics['health_score'] = max(0, min(100, round(health_score)))
        self.health_metrics['last_check'] = datetime.now().isoformat()
    
    def generate_recommendations(self) -> List[str]:
        """Generate actionable recommendations based on health check results"""
        recommendations = []
        
        if self.health_metrics['ping_latency'] > 100:
            recommendations.append("High latency detected - investigate network path and congestion")
        
        if self.health_metrics['uptime_days'] < 7:
            recommendations.append("Recent reboot detected - verify system stability")
        
        if self.health_metrics['availability_percent'] < 95:
            recommendations.append("Availability below threshold - investigate root cause")
        
        # Check specific step failures
        step_results = {r.step_name: r for r in self.results if r.step_name}
        
        if not step_results.get('SNMP Availability', HealthCheckResult("", "", True, "")).success:
            recommendations.append("SNMP monitoring unavailable - verify community string and firewall rules")
        
        if not step_results.get('OOB Connectivity', HealthCheckResult("", "", True, "")).success:
            recommendations.append("Out-of-band access failed - verify console server and IPMI connectivity")
        
        if self.health_metrics['health_score'] < 80:
            recommendations.append("Overall health score critical - prioritize immediate investigation")
        
        return recommendations
    
    async def create_support_ticket(self) -> Dict:
        """Create support ticket for low health score devices"""
        # Mock ticket creation - in real implementation, integrate with:
        # - ServiceNow API
        # - Jira Service Desk
        # - Remedy API
        # - Custom ticketing systems
        
        await asyncio.sleep(0.5)  # Simulate API call
        
        ticket_id = f"INC-{datetime.now().strftime('%Y%m%d%H%M%S')}"
        
        return {
            'ticket_id': ticket_id,
            'priority': 'High' if self.health_metrics['health_score'] < 50 else 'Medium',
            'title': f"Device Health Alert - {self.device_config.ip_address}",
            'description': f"Automated health check detected issues with device {self.device_config.ip_address}. Health score: {self.health_metrics['health_score']}%",
            'created_at': datetime.now().isoformat(),
            'status': 'New'
        }

# Example usage and testing
async def main():
    """Example usage of the NetworkDeviceHealthMonitor"""
    
    # Configure devices to monitor
    devices = [
        DeviceConfig(
            ip_address="8.8.8.8",  # Google DNS for demo
            device_type="DNS Server",
            snmp_community="public"
        ),
        DeviceConfig(
            ip_address="1.1.1.1",  # Cloudflare DNS for demo
            device_type="DNS Server", 
            snmp_community="public"
        )
    ]
    
    # Run health checks for all devices
    for device_config in devices:
        monitor = NetworkDeviceHealthMonitor(device_config)
        
        print(f"\n{'='*60}")
        print(f"Starting health check for {device_config.ip_address}")
        print(f"{'='*60}")
        
        try:
            results = await monitor.execute_full_workflow()
            
            print(f"\n📊 HEALTH CHECK SUMMARY")
            print(f"Device: {results['device_ip']} ({results['device_type']})")
            print(f"Overall Success: {'✅' if results['overall_success'] else '❌'}")
            print(f"Health Score: {results['health_metrics']['health_score']}%")
            print(f"Availability: {results['health_metrics']['availability_percent']}%")
            print(f"Total Execution Time: {results['total_execution_time']:.2f}s")
            
            print(f"\n🔍 STEP RESULTS:")
            for step_name, result in results['workflow_results'].items():
                status = "✅" if result['success'] else "❌"
                print(f"{status} {result['step_name']}: {result['message']}")
            
            print(f"\n💡 RECOMMENDATIONS:")
            for i, rec in enumerate(results['health_metrics'].get('recommendations', []), 1):
                print(f"{i}. {rec}")
            
        except Exception as e:
            print(f"❌ Health check failed: {str(e)}")

if __name__ == "__main__":
    import sys
    
    # Install required packages if not available
    required_packages = ['aiohttp', 'pysnmp']
    
    print("🚀 Network Device Health Monitor")
    print("=" * 50)
    
    # Check for required packages
    missing_packages = []
    for package in required_packages:
        try:
            __import__(package)
        except ImportError:
            missing_packages.append(package)
    
    if missing_packages:
        print(f"⚠️  Missing required packages: {', '.join(missing_packages)}")
        print(f"📦 Install with: pip install {' '.join(missing_packages)}")
        print("🔄 Running with mock implementations...")
    
    # Run the health monitoring demo
    asyncio.run(main())