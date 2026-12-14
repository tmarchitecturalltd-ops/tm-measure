require 'json'

package = JSON.parse(File.read(File.join(__dir__, 'package.json')))

Pod::Spec.new do |s|
  s.name = 'TmDesignsCapacitorRoomplan'
  s.version = package['version']
  s.summary = package['description']
  s.license = { :type => 'Proprietary', :text => 'Copyright TM Architectural Designs Ltd.' }
  s.homepage = 'https://tm-architectural.co.uk'
  s.author = { 'TM Architectural Designs' => 'inquiries@tmdesignsltd.com' }
  s.source = { :git => 'https://tm-architectural.co.uk/capacitor-roomplan.git', :tag => s.version.to_s }
  s.source_files = 'ios/Plugin/**/*.{swift,h,m}'
  # 15.0, not 14.0. Xcode 27 dropped iOS 14 outright -- "the range of
  # supported deployment target versions is 15.0 to 27.2.x" -- so a pod
  # asking for 14.0 fails the archive rather than merely warning. The
  # app itself has targeted 15.0 all along; only the pods lagged.
  s.ios.deployment_target = '15.0'
  s.dependency 'Capacitor'
  s.swift_versions = ['5.1']
  # RoomPlan is only linked at runtime behind #if canImport(RoomPlan) +
  # #available(iOS 16.0, *), so we can keep the pod's deployment target
  # at 14.0 without preventing RoomPlan symbols from resolving on newer
  # devices.
  s.weak_frameworks = ['RoomPlan']
  # ARKit and SceneKit, for the floor tracer. Linked normally rather
  # than weakly: both have existed since iOS 11, comfortably below this
  # pod's 14.0 target, so there is no version to guard against. The
  # guard that matters for them is ARWorldTrackingConfiguration.isSupported,
  # which is about the chip and is checked at runtime.
  s.frameworks = ['ARKit', 'SceneKit']
end
