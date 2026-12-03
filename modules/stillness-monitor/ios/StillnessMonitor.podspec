Pod::Spec.new do |s|
  s.name           = 'StillnessMonitor'
  s.version        = '1.0.0'
  s.summary        = 'iOS Screen Time abstraction stub for Stillness'
  s.description    = 'Ready-to-connect Swift interface for FamilyControls / DeviceActivity / ManagedSettings.'
  s.author         = 'Stillness'
  s.homepage       = 'https://stillness.local'
  s.platforms      = { :ios => '16.0' }
  s.source         = { :git => '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
end
