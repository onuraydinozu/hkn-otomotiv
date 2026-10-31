import os
import uuid

def gen_id():
    return uuid.uuid4().hex[:24].upper()

def create_mac_project(base_dir, project_name="HKNPortal"):
    proj_dir = os.path.join(base_dir, f"{project_name}.xcodeproj")
    os.makedirs(proj_dir, exist_ok=True)
    os.makedirs(os.path.join(proj_dir, "project.xcworkspace"), exist_ok=True)

    # Workspace data
    xcworkspacedata = """<?xml version="1.0" encoding="UTF-8"?>
<Workspace
   version = "1.0">
   <FileRef
      location = "self:">
   </FileRef>
</Workspace>
"""
    with open(os.path.join(proj_dir, "project.xcworkspace", "contents.xcworkspacedata"), "w") as f:
        f.write(xcworkspacedata)

    # IDs
    main_group_id = gen_id()
    src_group_id = gen_id()
    res_group_id = gen_id()
    products_group_id = gen_id()
    frameworks_group_id = gen_id()
    
    proj_id = gen_id()
    target_id = gen_id()
    product_ref_id = gen_id()

    # Source files
    server_swift_id = gen_id()
    server_build_id = gen_id()
    webview_swift_id = gen_id()
    webview_build_id = gen_id()
    appdelegate_swift_id = gen_id()
    appdelegate_build_id = gen_id()
    main_swift_id = gen_id()
    main_build_id = gen_id()

    # Resources
    info_plist_id = gen_id()
    entitlements_id = gen_id()
    icon_icns_id = gen_id()
    icon_build_id = gen_id()

    # Frameworks
    cocoa_ref_id = gen_id()
    cocoa_build_id = gen_id()
    webkit_ref_id = gen_id()
    webkit_build_id = gen_id()

    # Build phases
    sources_phase_id = gen_id()
    frameworks_phase_id = gen_id()
    resources_phase_id = gen_id()

    # Configs
    proj_debug_id = gen_id()
    proj_release_id = gen_id()
    proj_conf_list_id = gen_id()

    target_debug_id = gen_id()
    target_release_id = gen_id()
    target_conf_list_id = gen_id()

    pbxproj = f"""// !$*UTF8*$!
{{
	archiveVersion = 1;
	classes = {{
	}};
	objectVersion = 56;
	objects = {{

/* Begin PBXBuildFile section */
		{server_build_id} /* ServerManager.swift in Sources */ = {{isa = PBXBuildFile; fileRef = {server_swift_id} /* ServerManager.swift */; }};
		{webview_build_id} /* WebViewController.swift in Sources */ = {{isa = PBXBuildFile; fileRef = {webview_swift_id} /* WebViewController.swift */; }};
		{appdelegate_build_id} /* AppDelegate.swift in Sources */ = {{isa = PBXBuildFile; fileRef = {appdelegate_swift_id} /* AppDelegate.swift */; }};
		{main_build_id} /* main.swift in Sources */ = {{isa = PBXBuildFile; fileRef = {main_swift_id} /* main.swift */; }};
		{icon_build_id} /* AppIcon.icns in Resources */ = {{isa = PBXBuildFile; fileRef = {icon_icns_id} /* AppIcon.icns */; }};
		{cocoa_build_id} /* Cocoa.framework in Frameworks */ = {{isa = PBXBuildFile; fileRef = {cocoa_ref_id} /* Cocoa.framework */; }};
		{webkit_build_id} /* WebKit.framework in Frameworks */ = {{isa = PBXBuildFile; fileRef = {webkit_ref_id} /* WebKit.framework */; }};
/* End PBXBuildFile section */

/* Begin PBXFileReference section */
		{product_ref_id} /* HKN Portal.app */ = {{isa = PBXFileReference; explicitFileType = wrapper.application; includeInIndex = 0; path = "HKN Portal.app"; sourceTree = BUILT_PRODUCTS_DIR; }};
		{server_swift_id} /* ServerManager.swift */ = {{isa = PBXFileReference; lastKnownFileType = sourcecode.swift; path = ServerManager.swift; sourceTree = "<group>"; }};
		{webview_swift_id} /* WebViewController.swift */ = {{isa = PBXFileReference; lastKnownFileType = sourcecode.swift; path = WebViewController.swift; sourceTree = "<group>"; }};
		{appdelegate_swift_id} /* AppDelegate.swift */ = {{isa = PBXFileReference; lastKnownFileType = sourcecode.swift; path = AppDelegate.swift; sourceTree = "<group>"; }};
		{main_swift_id} /* main.swift */ = {{isa = PBXFileReference; lastKnownFileType = sourcecode.swift; path = main.swift; sourceTree = "<group>"; }};
		{info_plist_id} /* Info.plist */ = {{isa = PBXFileReference; lastKnownFileType = text.plist.xml; path = Info.plist; sourceTree = "<group>"; }};
		{entitlements_id} /* HKNPortal.entitlements */ = {{isa = PBXFileReference; lastKnownFileType = text.plist.entitlements; path = HKNPortal.entitlements; sourceTree = "<group>"; }};
		{icon_icns_id} /* AppIcon.icns */ = {{isa = PBXFileReference; lastKnownFileType = image.icns; path = AppIcon.icns; sourceTree = "<group>"; }};
		{cocoa_ref_id} /* Cocoa.framework */ = {{isa = PBXFileReference; lastKnownFileType = wrapper.framework; name = Cocoa.framework; path = System/Library/Frameworks/Cocoa.framework; sourceTree = SDKROOT; }};
		{webkit_ref_id} /* WebKit.framework */ = {{isa = PBXFileReference; lastKnownFileType = wrapper.framework; name = WebKit.framework; path = System/Library/Frameworks/WebKit.framework; sourceTree = SDKROOT; }};
/* End PBXFileReference section */

/* Begin PBXFrameworksBuildPhase section */
		{frameworks_phase_id} /* Frameworks */ = {{
			isa = PBXFrameworksBuildPhase;
			buildActionMask = 2147483647;
			files = (
				{cocoa_build_id} /* Cocoa.framework in Frameworks */,
				{webkit_build_id} /* WebKit.framework in Frameworks */,
			);
			runOnlyForDeploymentPostprocessing = 0;
		}};
/* End PBXFrameworksBuildPhase section */

/* Begin PBXGroup section */
		{main_group_id} = {{
			isa = PBXGroup;
			children = (
				{src_group_id} /* Sources */,
				{res_group_id} /* Resources */,
				{frameworks_group_id} /* Frameworks */,
				{products_group_id} /* Products */,
			);
			sourceTree = "<group>";
		}};
		{src_group_id} /* Sources */ = {{
			isa = PBXGroup;
			children = (
				{main_swift_id} /* main.swift */,
				{appdelegate_swift_id} /* AppDelegate.swift */,
				{webview_swift_id} /* WebViewController.swift */,
				{server_swift_id} /* ServerManager.swift */,
			);
			name = Sources;
			path = HKNPortal/Sources;
			sourceTree = "<group>";
		}};
		{res_group_id} /* Resources */ = {{
			isa = PBXGroup;
			children = (
				{icon_icns_id} /* AppIcon.icns */,
				{info_plist_id} /* Info.plist */,
				{entitlements_id} /* HKNPortal.entitlements */,
			);
			name = Resources;
			path = HKNPortal/Resources;
			sourceTree = "<group>";
		}};
		{frameworks_group_id} /* Frameworks */ = {{
			isa = PBXGroup;
			children = (
				{cocoa_ref_id} /* Cocoa.framework */,
				{webkit_ref_id} /* WebKit.framework */,
			);
			name = Frameworks;
			sourceTree = "<group>";
		}};
		{products_group_id} /* Products */ = {{
			isa = PBXGroup;
			children = (
				{product_ref_id} /* HKN Portal.app */,
			);
			name = Products;
			sourceTree = "<group>";
		}};
/* End PBXGroup section */

/* Begin PBXNativeTarget section */
		{target_id} /* HKN Portal */ = {{
			isa = PBXNativeTarget;
			buildConfigurationList = {target_conf_list_id} /* Build configuration list for PBXNativeTarget "HKN Portal" */;
			buildPhases = (
				{sources_phase_id} /* Sources */,
				{frameworks_phase_id} /* Frameworks */,
				{resources_phase_id} /* Resources */,
			);
			buildRules = (
			);
			dependencies = (
			);
			name = "HKN Portal";
			productName = "HKN Portal";
			productReference = {product_ref_id} /* HKN Portal.app */;
			productType = "com.apple.product-type.application";
		}};
/* End PBXNativeTarget section */

/* Begin PBXProject section */
		{proj_id} /* Project object */ = {{
			isa = PBXProject;
			attributes = {{
				BuildIndependentTargetsInParallel = 1;
				LastSwiftUpdateCheck = 1500;
				LastUpgradeCheck = 1500;
				TargetAttributes = {{
					{target_id} = {{
						CreatedOnToolsVersion = 15.0;
					}};
				}};
			}};
			buildConfigurationList = {proj_conf_list_id} /* Build configuration list for PBXProject "HKN Portal" */;
			compatibilityVersion = "Xcode 14.0";
			developmentRegion = tr;
			hasScannedForEncodings = 0;
			knownRegions = (
				tr,
				en,
				Base,
			);
			mainGroup = {main_group_id};
			productRefGroup = {products_group_id} /* Products */;
			projectDirPath = "";
			projectRoot = "";
			targets = (
				{target_id} /* HKN Portal */,
			);
		}};
/* End PBXProject section */

/* Begin PBXResourcesBuildPhase section */
		{resources_phase_id} /* Resources */ = {{
			isa = PBXResourcesBuildPhase;
			buildActionMask = 2147483647;
			files = (
				{icon_build_id} /* AppIcon.icns in Resources */,
			);
			runOnlyForDeploymentPostprocessing = 0;
		}};
/* End PBXResourcesBuildPhase section */

/* Begin PBXSourcesBuildPhase section */
		{sources_phase_id} /* Sources */ = {{
			isa = PBXSourcesBuildPhase;
			buildActionMask = 2147483647;
			files = (
				{main_build_id} /* main.swift in Sources */,
				{appdelegate_build_id} /* AppDelegate.swift in Sources */,
				{webview_build_id} /* WebViewController.swift in Sources */,
				{server_build_id} /* ServerManager.swift in Sources */,
			);
			runOnlyForDeploymentPostprocessing = 0;
		}};
/* End PBXSourcesBuildPhase section */

/* Begin XCBuildConfiguration section */
		{proj_debug_id} /* Debug */ = {{
			isa = XCBuildConfiguration;
			buildSettings = {{
				ALWAYS_SEARCH_USER_PATHS = NO;
				CLANG_ANALYZER_NONNULL = YES;
				CLANG_CXX_LANGUAGE_STANDARD = "gnu++20";
				CLANG_ENABLE_MODULES = YES;
				CLANG_ENABLE_OBJC_ARC = YES;
				COPY_PHASE_STRIP = NO;
				DEBUG_INFORMATION_FORMAT = dwarf;
				ENABLE_STRICT_OBJC_MSGSEND = YES;
				ENABLE_TESTABILITY = YES;
				GCC_DYNAMIC_NO_PIC = NO;
				GCC_OPTIMIZATION_LEVEL = 0;
				GCC_PREPROCESSOR_DEFINITIONS = (
					"DEBUG=1",
					"$(inherited)",
				);
				GCC_WARN_64_TO_32_BIT_CONVERSION = YES;
				GCC_WARN_ABOUT_RETURN_TYPE = YES_ERROR;
				GCC_WARN_UNINITIALIZED_AUTOS = YES_AGGRESSIVE;
				MTL_ENABLE_DEBUG_INFO = INCLUDE_SOURCE;
				MTL_FAST_MATH = YES;
				ONLY_ACTIVE_ARCH = YES;
				SWIFT_ACTIVE_COMPILATION_CONDITIONS = "DEBUG $(inherited)";
				SWIFT_OPTIMIZATION_LEVEL = "-Onone";
			}};
			name = Debug;
		}};
		{proj_release_id} /* Release */ = {{
			isa = XCBuildConfiguration;
			buildSettings = {{
				ALWAYS_SEARCH_USER_PATHS = NO;
				CLANG_ANALYZER_NONNULL = YES;
				CLANG_CXX_LANGUAGE_STANDARD = "gnu++20";
				CLANG_ENABLE_MODULES = YES;
				CLANG_ENABLE_OBJC_ARC = YES;
				COPY_PHASE_STRIP = NO;
				DEBUG_INFORMATION_FORMAT = "dwarf-with-dsym";
				ENABLE_NS_ASSERTIONS = NO;
				ENABLE_STRICT_OBJC_MSGSEND = YES;
				GCC_WARN_64_TO_32_BIT_CONVERSION = YES;
				GCC_WARN_ABOUT_RETURN_TYPE = YES_ERROR;
				GCC_WARN_UNINITIALIZED_AUTOS = YES_AGGRESSIVE;
				MTL_ENABLE_DEBUG_INFO = NO;
				MTL_FAST_MATH = YES;
				SWIFT_COMPILATION_MODE = wholemodule;
			}};
			name = Release;
		}};
		{target_debug_id} /* Debug */ = {{
			isa = XCBuildConfiguration;
			buildSettings = {{
				ASSETCATALOG_COMPILER_APPICON_NAME = AppIcon;
				CODE_SIGN_STYLE = Automatic;
				COMBINE_HIDPI_IMAGES = YES;
				CURRENT_PROJECT_VERSION = 1;
				ENABLE_PREVIEWS = YES;
				GENERATE_INFOPLIST_FILE = NO;
				INFOPLIST_FILE = HKNPortal/Resources/Info.plist;
				CODE_SIGN_ENTITLEMENTS = HKNPortal/Resources/HKNPortal.entitlements;
				LD_RUNPATH_SEARCH_PATHS = (
					"$(inherited)",
					"@executable_path/../Frameworks",
				);
				MACOSX_DEPLOYMENT_TARGET = 13.0;
				MARKETING_VERSION = 1.0.0;
				PRODUCT_BUNDLE_IDENTIFIER = "com.hkn.portal";
				PRODUCT_NAME = "HKN Portal";
				SDKROOT = macosx;
				SUPPORTED_PLATFORMS = macosx;
				SWIFT_VERSION = 5.0;
			}};
			name = Debug;
		}};
		{target_release_id} /* Release */ = {{
			isa = XCBuildConfiguration;
			buildSettings = {{
				ASSETCATALOG_COMPILER_APPICON_NAME = AppIcon;
				CODE_SIGN_STYLE = Automatic;
				COMBINE_HIDPI_IMAGES = YES;
				CURRENT_PROJECT_VERSION = 1;
				ENABLE_PREVIEWS = YES;
				GENERATE_INFOPLIST_FILE = NO;
				INFOPLIST_FILE = HKNPortal/Resources/Info.plist;
				CODE_SIGN_ENTITLEMENTS = HKNPortal/Resources/HKNPortal.entitlements;
				LD_RUNPATH_SEARCH_PATHS = (
					"$(inherited)",
					"@executable_path/../Frameworks",
				);
				MACOSX_DEPLOYMENT_TARGET = 13.0;
				MARKETING_VERSION = 1.0.0;
				PRODUCT_BUNDLE_IDENTIFIER = "com.hkn.portal";
				PRODUCT_NAME = "HKN Portal";
				SDKROOT = macosx;
				SUPPORTED_PLATFORMS = macosx;
				SWIFT_VERSION = 5.0;
			}};
			name = Release;
		}};
/* End XCBuildConfiguration section */

/* Begin XCConfigurationList section */
		{proj_conf_list_id} /* Build configuration list for PBXProject "HKN Portal" */ = {{
			isa = XCConfigurationList;
			buildConfigurations = (
				{proj_debug_id} /* Debug */,
				{proj_release_id} /* Release */,
			);
			defaultConfigurationIsVisible = 0;
			defaultConfigurationName = Release;
		}};
		{target_conf_list_id} /* Build configuration list for PBXNativeTarget "HKN Portal" */ = {{
			isa = XCConfigurationList;
			buildConfigurations = (
				{target_debug_id} /* Debug */,
				{target_release_id} /* Release */,
			);
			defaultConfigurationIsVisible = 0;
			defaultConfigurationName = Release;
		}};
/* End XCConfigurationList section */

	}};
	rootObject = {proj_id} /* Project object */;
}}
"""
    with open(os.path.join(proj_dir, "project.pbxproj"), "w") as f:
        f.write(pbxproj)

    print(f"Xcode Project generated at: {proj_dir}")

if __name__ == "__main__":
    create_mac_project("/Users/onuraydin/.gemini/antigravity/scratch/hkn-otomotiv-guncel/macos-app", "HKNPortal")
