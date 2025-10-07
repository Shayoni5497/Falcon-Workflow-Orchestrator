"""
Enhanced Device Health Monitor with Weather Integration
Integrates Open-Meteo API to correlate weather conditions with device performance
"""

import requests
import json
import time
import asyncio
import aiohttp
from datetime import datetime, timedelta
from dataclasses import dataclass, asdict
from typing import List, Dict, Optional, Tuple
import logging

# Configure logging
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

@dataclass
class WeatherConditions:
    """Weather data that might affect network infrastructure"""
    temperature: float
    humidity: float
    precipitation: float
    wind_speed: float
    weather_code: int
    visibility: float
    timestamp: str
    
    def get_risk_level(self) -> str:
        """Assess weather risk to network equipment"""
        risk_factors = []
        
        # Temperature risks (extreme heat/cold)
        if self.temperature > 35 or self.temperature < -10:
            risk_factors.append("extreme_temperature")
        
        # High humidity can cause equipment issues
        if self.humidity > 85:
            risk_factors.append("high_humidity")
            
        # Precipitation can affect outdoor equipment
        if self.precipitation > 5:
            risk_factors.append("heavy_precipitation")
            
        # High winds can affect wireless links and towers
        if self.wind_speed > 50:  # km/h
            risk_factors.append("high_winds")
            
        # Poor visibility may indicate fog/storms
        if self.visibility < 1000:  # meters
            risk_factors.append("poor_visibility")
            
        if len(risk_factors) >= 3:
            return "HIGH"
        elif len(risk_factors) >= 1:
            return "MEDIUM"
        else:
            return "LOW"

@dataclass
class DeviceStatus:
    """Enhanced device status including weather correlation"""
    device_id: str
    ip_address: str
    location: Dict[str, float]  # lat, lon
    is_reachable: bool
    response_time: float
    uptime: str
    cpu_usage: float
    memory_usage: float
    temperature: float
    last_check: str
    weather: Optional[WeatherConditions] = None
    weather_risk: str = "UNKNOWN"
    
    def calculate_health_score(self) -> float:
        """Calculate overall health score (0-100) including weather impact"""
        base_score = 100
        
        # Connectivity penalty
        if not self.is_reachable:
            base_score -= 50
        elif self.response_time > 1000:  # ms
            base_score -= 20
        elif self.response_time > 500:
            base_score -= 10
            
        # Performance penalty
        if self.cpu_usage > 90:
            base_score -= 20
        elif self.cpu_usage > 70:
            base_score -= 10
            
        if self.memory_usage > 90:
            base_score -= 15
        elif self.memory_usage > 75:
            base_score -= 8
            
        # Temperature penalty
        if self.temperature > 80:
            base_score -= 15
        elif self.temperature > 70:
            base_score -= 8
            
        # Weather impact
        if self.weather_risk == "HIGH":
            base_score -= 15
        elif self.weather_risk == "MEDIUM":
            base_score -= 8
            
        return max(0, base_score)

class WeatherService:
    """Service to get weather data from Open-Meteo API"""
    
    BASE_URL = "https://api.open-meteo.com/v1"
    
    async def get_current_weather(self, latitude: float, longitude: float) -> Optional[WeatherConditions]:
        """Get current weather conditions for a location"""
        try:
            params = {
                'latitude': latitude,
                'longitude': longitude,
                'current': [
                    'temperature_2m',
                    'relative_humidity_2m',
                    'precipitation',
                    'wind_speed_10m',
                    'weather_code',
                    'visibility'
                ],
                'timezone': 'auto'
            }
            
            async with aiohttp.ClientSession() as session:
                async with session.get(f"{self.BASE_URL}/forecast", params=params) as response:
                    if response.status == 200:
                        data = await response.json()
                        current = data['current']
                        
                        return WeatherConditions(
                            temperature=current.get('temperature_2m', 0),
                            humidity=current.get('relative_humidity_2m', 0),
                            precipitation=current.get('precipitation', 0),
                            wind_speed=current.get('wind_speed_10m', 0),
                            weather_code=current.get('weather_code', 0),
                            visibility=current.get('visibility', 10000),
                            timestamp=datetime.now().isoformat()
                        )
        except Exception as e:
            logger.error(f"Weather API error: {e}")
            return None
    
    async def get_weather_forecast(self, latitude: float, longitude: float, days: int = 3) -> List[Dict]:
        """Get weather forecast that might affect network operations"""
        try:
            params = {
                'latitude': latitude,
                'longitude': longitude,
                'daily': [
                    'temperature_2m_max',
                    'temperature_2m_min',
                    'precipitation_sum',
                    'wind_speed_10m_max',
                    'weather_code'
                ],
                'timezone': 'auto',
                'forecast_days': days
            }
            
            async with aiohttp.ClientSession() as session:
                async with session.get(f"{self.BASE_URL}/forecast", params=params) as response:
                    if response.status == 200:
                        data = await response.json()
                        return data['daily']
        except Exception as e:
            logger.error(f"Weather forecast error: {e}")
            return []

class EnhancedNetworkMonitor:
    """Enhanced network monitoring with weather correlation"""
    
    def __init__(self):
        self.weather_service = WeatherService()
        self.devices = []
        self.monitoring_active = False
        
    def add_device(self, device_id: str, ip_address: str, latitude: float, longitude: float):
        """Add a device to monitor with location for weather correlation"""
        device = {
            'device_id': device_id,
            'ip_address': ip_address,
            'location': {'lat': latitude, 'lon': longitude},
            'last_status': None
        }
        self.devices.append(device)
        logger.info(f"Added device {device_id} at {ip_address} (Location: {latitude}, {longitude})")
    
    async def check_device_health(self, device: Dict) -> DeviceStatus:
        """Check device health including weather conditions"""
        # Simulate device health check (replace with actual SNMP/SSH/API calls)
        import random
        
        # Get weather data
        weather = await self.weather_service.get_current_weather(
            device['location']['lat'], 
            device['location']['lon']
        )
        
        # Simulate device metrics (replace with real monitoring)
        is_reachable = random.choice([True, True, True, False])  # 75% uptime
        response_time = random.uniform(10, 1500) if is_reachable else 0
        cpu_usage = random.uniform(20, 95)
        memory_usage = random.uniform(30, 90)
        device_temp = random.uniform(45, 85)
        
        # Create device status
        status = DeviceStatus(
            device_id=device['device_id'],
            ip_address=device['ip_address'],
            location=device['location'],
            is_reachable=is_reachable,
            response_time=response_time,
            uptime=f"{random.randint(1, 365)} days",
            cpu_usage=cpu_usage,
            memory_usage=memory_usage,
            temperature=device_temp,
            last_check=datetime.now().isoformat(),
            weather=weather,
            weather_risk=weather.get_risk_level() if weather else "UNKNOWN"
        )
        
        return status
    
    async def monitor_all_devices(self) -> List[DeviceStatus]:
        """Monitor all devices and their weather conditions"""
        tasks = [self.check_device_health(device) for device in self.devices]
        results = await asyncio.gather(*tasks)
        return results
    
    def generate_weather_alerts(self, device_status: List[DeviceStatus]) -> List[Dict]:
        """Generate alerts based on weather conditions affecting devices"""
        alerts = []
        
        for status in device_status:
            if not status.weather:
                continue
                
            weather_risk = status.weather.get_risk_level()
            if weather_risk in ["HIGH", "MEDIUM"]:
                alert = {
                    'device_id': status.device_id,
                    'alert_type': 'WEATHER_RISK',
                    'severity': weather_risk,
                    'message': f"Weather conditions may affect device {status.device_id}",
                    'weather_conditions': {
                        'temperature': status.weather.temperature,
                        'humidity': status.weather.humidity,
                        'precipitation': status.weather.precipitation,
                        'wind_speed': status.weather.wind_speed
                    },
                    'recommendations': self._get_weather_recommendations(status.weather),
                    'timestamp': datetime.now().isoformat()
                }
                alerts.append(alert)
        
        return alerts
    
    def _get_weather_recommendations(self, weather: WeatherConditions) -> List[str]:
        """Get recommendations based on weather conditions"""
        recommendations = []
        
        if weather.temperature > 35:
            recommendations.append("Check cooling systems and ventilation")
            recommendations.append("Monitor for thermal shutdowns")
        elif weather.temperature < -10:
            recommendations.append("Check for freeze-related issues")
            
        if weather.humidity > 85:
            recommendations.append("Monitor for condensation in equipment")
            recommendations.append("Check dehumidification systems")
            
        if weather.precipitation > 5:
            recommendations.append("Inspect outdoor equipment seals")
            recommendations.append("Check drainage around equipment")
            
        if weather.wind_speed > 50:
            recommendations.append("Inspect wireless links and antennas")
            recommendations.append("Check tower and mounting stability")
            
        return recommendations
    
    async def run_comprehensive_check(self) -> Dict:
        """Run comprehensive check including weather correlation"""
        logger.info("Starting comprehensive device and weather check...")
        
        # Monitor all devices
        device_statuses = await self.monitor_all_devices()
        
        # Generate weather alerts
        weather_alerts = self.generate_weather_alerts(device_statuses)
        
        # Calculate overall health metrics
        total_devices = len(device_statuses)
        healthy_devices = sum(1 for status in device_statuses if status.calculate_health_score() > 80)
        weather_risk_devices = sum(1 for status in device_statuses if status.weather_risk in ["HIGH", "MEDIUM"])
        
        # Generate summary
        summary = {
            'timestamp': datetime.now().isoformat(),
            'total_devices': total_devices,
            'healthy_devices': healthy_devices,
            'devices_at_weather_risk': weather_risk_devices,
            'overall_health_percentage': (healthy_devices / total_devices * 100) if total_devices > 0 else 0,
            'device_statuses': [asdict(status) for status in device_statuses],
            'weather_alerts': weather_alerts,
            'summary_metrics': {
                'avg_response_time': sum(s.response_time for s in device_statuses if s.is_reachable) / max(1, sum(1 for s in device_statuses if s.is_reachable)),
                'avg_cpu_usage': sum(s.cpu_usage for s in device_statuses) / len(device_statuses),
                'avg_memory_usage': sum(s.memory_usage for s in device_statuses) / len(device_statuses),
                'avg_temperature': sum(s.temperature for s in device_statuses) / len(device_statuses)
            }
        }
        
        return summary

async def main():
    """Demonstrate the enhanced monitoring system"""
    monitor = EnhancedNetworkMonitor()
    
    # Add sample network devices with their locations
    monitor.add_device("CORE-SW-01", "192.168.1.10", 40.7128, -74.0060)  # New York
    monitor.add_device("EDGE-RTR-01", "192.168.1.1", 34.0522, -118.2437)  # Los Angeles
    monitor.add_device("ACCESS-SW-01", "192.168.1.20", 41.8781, -87.6298)  # Chicago
    monitor.add_device("WIRELESS-AP-01", "192.168.1.50", 29.7604, -95.3698)  # Houston
    monitor.add_device("FIREWALL-01", "192.168.1.254", 39.9526, -75.1652)  # Philadelphia
    
    print("🌐 Enhanced Network Device Health Monitor")
    print("=" * 60)
    print("🌤️  Now with Weather Integration!")
    print("=" * 60)
    
    # Run comprehensive check
    results = await monitor.run_comprehensive_check()
    
    # Display results
    print(f"\n📊 MONITORING SUMMARY")
    print(f"Timestamp: {results['timestamp']}")
    print(f"Total Devices: {results['total_devices']}")
    print(f"Healthy Devices: {results['healthy_devices']}")
    print(f"Weather Risk Devices: {results['devices_at_weather_risk']}")
    print(f"Overall Health: {results['overall_health_percentage']:.1f}%")
    
    print(f"\n📈 PERFORMANCE METRICS")
    metrics = results['summary_metrics']
    print(f"Average Response Time: {metrics['avg_response_time']:.1f}ms")
    print(f"Average CPU Usage: {metrics['avg_cpu_usage']:.1f}%")
    print(f"Average Memory Usage: {metrics['avg_memory_usage']:.1f}%")
    print(f"Average Device Temperature: {metrics['avg_temperature']:.1f}°C")
    
    print(f"\n🌡️  DEVICE STATUS WITH WEATHER")
    print("-" * 80)
    for status_dict in results['device_statuses']:
        status = DeviceStatus(**status_dict)
        weather = status.weather
        
        print(f"\n🖥️  {status.device_id} ({status.ip_address})")
        print(f"   Status: {'✅ ONLINE' if status.is_reachable else '❌ OFFLINE'}")
        print(f"   Response: {status.response_time:.1f}ms")
        print(f"   Health Score: {status.calculate_health_score():.1f}/100")
        print(f"   CPU: {status.cpu_usage:.1f}% | Memory: {status.memory_usage:.1f}% | Temp: {status.temperature:.1f}°C")
        
        if weather:
            print(f"   🌤️  Weather: {weather.temperature:.1f}°C, {weather.humidity:.1f}% humidity")
            print(f"   🌊 Precipitation: {weather.precipitation:.1f}mm | Wind: {weather.wind_speed:.1f}km/h")
            print(f"   ⚠️  Weather Risk: {status.weather_risk}")
    
    # Display weather alerts
    if results['weather_alerts']:
        print(f"\n⚠️  WEATHER ALERTS")
        print("-" * 40)
        for alert in results['weather_alerts']:
            print(f"\n🚨 {alert['alert_type']} - {alert['severity']}")
            print(f"   Device: {alert['device_id']}")
            print(f"   {alert['message']}")
            if alert['recommendations']:
                print("   Recommendations:")
                for rec in alert['recommendations']:
                    print(f"   • {rec}")
    
    # Save results to file
    with open('network_health_report.json', 'w') as f:
        json.dump(results, f, indent=2)
    
    print(f"\n💾 Full report saved to 'network_health_report.json'")
    print("\n" + "=" * 60)
    print("✅ Monitoring complete! Weather-enhanced network health check finished.")

if __name__ == "__main__":
    asyncio.run(main())